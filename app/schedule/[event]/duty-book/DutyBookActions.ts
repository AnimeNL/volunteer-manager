// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { forbidden, notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { DutyBookSummaryTask } from '@lib/scheduler/tasks/DutyBookSummaryTask';
import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { requireScheduleAccess } from '../lib/access';
import { storeBlobData } from '@lib/database/BlobStore';
import db, { kFileType, tDutyBook, tDutyBookAttachments, tDutyBookViewers } from '@lib/database';

/**
 * Maximum number of photo attachments allowed on a single Duty Book incident report.
 */
const kMaxIncidentPhotos = 4;

/**
 * Maximum decoded byte size accepted per resized Duty Book photo (2 MB).
 */
const kMaxPhotoBytes = 2 * 1024 * 1024;

/**
 * Minimum and maximum number of characters allowed for a Duty Book incident report.
 */
const kMinimumIncidentLength = 8;
const kMaximumIncidentLength = 10 * 1024;

/**
 * Zod schema describing the data required to mark a Duty Book incident as read.
 */
const kMarkIncidentAsReadData = z.object({
    /**
     * Unique slug of the event to which the Duty Book entry belongs.
     */
    event: z.string().nonempty(),

    /**
     * Unique ID of the Duty Book entry that the volunteer has read.
     */
    id: z.number().int().positive(),
});

/**
 * Server Action recording that the signed-in volunteer has read a Duty Book entry.
 */
export async function markIncidentAsRead(formData: unknown) {
    return executeServerAction(formData, kMarkIncidentAsReadData, async (data, props) => {
        const { event, user, volunteers } =
            await requireScheduleAccess(props.authenticationContext, data.event);

        const incident = await db.selectFrom(tDutyBook)
            .where(tDutyBook.dutyBookId.equals(data.id)
                .and(tDutyBook.dutyBookEventId.equals(event.id))
                .and(tDutyBook.dutyBookDeleted.isNull()))
            .select({
                authorUserId: tDutyBook.dutyBookUserId,
                hidden: tDutyBook.dutyBookHidden.isNotNull(),
                teamId: tDutyBook.dutyBookTeamId,
            })
            .executeSelectNoneOrOne();

        if (!incident || !volunteers.canSeeDutyBook(incident.teamId))
            notFound();

        const canAccessContent =
            !incident.hidden ||
            incident.authorUserId === user.id ||
            volunteers.canReadHiddenDutyBook(incident.teamId);

        if (!canAccessContent)
            notFound();

        await db.insertInto(tDutyBookViewers)
            .values({
                dutyBookId: data.id,
                dutyBookViewerUserId: user.id,
                dutyBookViewerDate: db.currentZonedDateTime(),
            })
            .onConflictDoNothing()
            .executeInsert();

        return { success: true };
    });
}

const kMaxPhotoBase64Length = Math.ceil(kMaxPhotoBytes / 3) * 4 + 16;

/**
 * Zod schema describing an optional resized photo attached to a Duty Book incident.
 */
const kIncidentPhotoData = z.object({
    base64: z.string().min(1).max(kMaxPhotoBase64Length),
    mimeType: z.enum([ 'image/jpeg', 'image/png', 'image/webp' ]),
});

/**
 * Zod schema describing the data required when reporting a new Duty Book incident.
 */
const kReportIncidentData = z.object({
    /**
     * Unique slug of the event for which the incident is being reported.
     */
    event: z.string().nonempty(),

    /**
     * Incident description provided by the signed-in volunteer.
     */
    incident: z.string().trim()
        .min(
            kMinimumIncidentLength,
            `Reports must have at least ${kMinimumIncidentLength} characters.`)
        .max(
            kMaximumIncidentLength,
            `Reports cannot exceed ${kMaximumIncidentLength} characters.`),

    /**
     * Optional resized photos attached to the incident (max 4).
     */
    photos: z.array(kIncidentPhotoData).max(kMaxIncidentPhotos).optional(),

    /**
     * Unique slug of the team to which the Duty Book entry belongs.
     */
    team: z.string().nonempty(),
});

/**
 * Server Action through which volunteers can report new Duty Book incidents.
 */
export async function reportIncident(formData: unknown) {
    return executeServerAction(formData, kReportIncidentData, async (data, props) => {
        const { event, eventState, user, volunteers } =
            await requireScheduleAccess(props.authenticationContext, data.event);

        const team = eventState?.volunteers.getTeam(data.team);
        if (!team || !volunteers.canSeeDutyBook(team.id))
            forbidden();

        const decodedPhotos: { bytes: Uint8Array<ArrayBuffer>; mimeType: string }[] = [];
        for (const photo of data.photos ?? []) {
            const buffer = Buffer.from(photo.base64, 'base64');
            if (!buffer.byteLength || buffer.byteLength > kMaxPhotoBytes) {
                return {
                    success: false,
                    error: 'Each photo must be smaller than 2 MB after resizing.',
                };
            }
            decodedPhotos.push({
                bytes: buffer,
                mimeType: photo.mimeType,
            });
        }

        const incidentId = await db.insertInto(tDutyBook)
            .values({
                dutyBookUserId: user.id,
                dutyBookEventId: event.id,
                dutyBookTeamId: team.id,
                dutyBookIncident: data.incident,
                dutyBookAiSummary: /* generated asynchronously= */ null,
                dutyBookCreated: db.currentZonedDateTime(),
                dutyBookUpdated: db.currentZonedDateTime(),
            })
            .returningLastInsertedId()
            .executeInsert();

        const uploadedFileIds = await Promise.all(decodedPhotos.map(photo =>
            storeBlobData({
                bytes: photo.bytes,
                mimeType: photo.mimeType,
                type: kFileType.DutyBookPhoto,
                userId: user.id,
            })));

        const attachmentRows = uploadedFileIds.flatMap((fileId, index) => fileId ? [{
            dutyBookId: incidentId,
            fileId,
            attachmentOrder: index,
            attachmentPublic: false,
        }] : []);

        await Promise.all([
            attachmentRows.length > 0
                ? db.insertInto(tDutyBookAttachments).values(attachmentRows).executeInsert()
                : Promise.resolve(),
            db.insertInto(tDutyBookViewers)
                .values({
                    dutyBookId: incidentId,
                    dutyBookViewerUserId: user.id,
                    dutyBookViewerDate: db.currentZonedDateTime(),
                })
                .onConflictDoNothing()
                .executeInsert(),
            DutyBookSummaryTask.Schedule({
                id: incidentId,
            }),
        ]);

        invalidateCache('event.duty-book', { eventId: event.id });

        LogBuilder.for('CreateDutyBookIncident')
            .withInitiatorUser(user)
            .withSeverity('Warning')
            .record({
                event: event.shortName,
                incidentId,
            });

        return {
            incidentId,
            success: true,
        };
    });
}
