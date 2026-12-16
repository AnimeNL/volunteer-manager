// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction, kNoDataRequired } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import { storeBlobData } from '@lib/database/BlobStore';
import db, { kFileType, tDutyBook, tDutyBookAttachments } from '@lib/database';

const kMaxPhotoBytes = 2 * 1024 * 1024;

/**
 * Server action that soft deletes a Duty Book entry. Data remains in the database.
 */
export async function deleteIncident(
    eventSlug: string, teamSlug: string, incidentId: number, formData: unknown)
{
    return executeServerAction(formData, kNoDataRequired, async (data, props) => {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'event.duty-book',
                operation: 'delete',
            });

        if (!team.flags.enableDutyBook)
            notFound();

        const affectedRows = await db.update(tDutyBook)
            .set({
                dutyBookDeleted: db.currentZonedDateTime(),
            })
            .where(tDutyBook.dutyBookId.equals(incidentId))
                .and(tDutyBook.dutyBookEventId.equals(event.id))
                .and(tDutyBook.dutyBookTeamId.equals(team.id))
                .and(tDutyBook.dutyBookDeleted.isNull())
            .executeUpdate();

        if (affectedRows > 0)
            invalidateCache('event.duty-book', { eventId: event.id });

        LogBuilder.for('DeleteDutyBookIncident')
            .withInitiatorUser(props.user)
            .withCondition(!!affectedRows)
            .withSeverity('Warning')
            .record({
                event: event.name,
                incidentId,
            });

        return {
            success: true,
            redirect: /* the duty book overview page= */ '../duty-book',
        };
    });
}

/**
 * Zod type that describes data necessary to update a Duty Book entry.
 */
const kUpdateDetailsData = z.object({
    summary: z.string().optional(),
    incident: z.string(),
});

/**
 * Server action that updates the details associated with a Duty Book entry.
 */
export async function updateDetails(
    eventSlug: string, teamSlug: string, incidentId: number, formData: unknown)
{
    return executeServerAction(formData, kUpdateDetailsData, async (data, props) => {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'event.duty-book',
                operation: 'update',
            });

        if (!team.flags.enableDutyBook)
            notFound();

        const affectedRows = await db.update(tDutyBook)
            .set({
                dutyBookAiSummary: data.summary,
                dutyBookIncident: data.incident,
            })
            .where(tDutyBook.dutyBookId.equals(incidentId))
                .and(tDutyBook.dutyBookEventId.equals(event.id))
                .and(tDutyBook.dutyBookTeamId.equals(team.id))
                .and(tDutyBook.dutyBookDeleted.isNull())
            .executeUpdate();

        if (affectedRows > 0)
            invalidateCache('event.duty-book', { eventId: event.id });

        LogBuilder.for('UpdateDutyBookIncident')
            .withInitiatorUser(props.user)
            .withCondition(!!affectedRows)
            .withSeverity('Info')
            .record({
                event: event.name,
                incidentId,
            });

        return { success: true };
    });
}

/**
 * Zod type that describes that an application decision has been made.
 */
const kUpdateVisibilityData = z.object({
    hidden: z.boolean(),
});

/**
 * Server action that updates the visibility status of a Duty Book entry. Hidden entries don't
 * reveal all information to volunteers, useful in case they contain sensitive information.
 */
export async function updateVisibility(
    eventSlug: string, teamSlug: string, incidentId: number, formData: unknown)
{
    return executeServerAction(formData, kUpdateVisibilityData, async (data, props) => {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'event.duty-book',

                // Note: All (senior) volunteers with read access to Duty Book entries can hide them
                // even though the ability to delete and/or edit them is separately restricted.
                operation: 'read',
            });

        if (!team.flags.enableDutyBook)
            notFound();

        const affectedRows = await db.update(tDutyBook)
            .set({
                dutyBookHidden:
                    data.hidden ? db.currentZonedDateTime()
                                : null,
            })
            .where(tDutyBook.dutyBookId.equals(incidentId))
                .and(tDutyBook.dutyBookEventId.equals(event.id))
                .and(tDutyBook.dutyBookTeamId.equals(team.id))
                .and(tDutyBook.dutyBookDeleted.isNull())
            .executeUpdate();

        if (affectedRows > 0)
            invalidateCache('event.duty-book', { eventId: event.id });

        LogBuilder.for('UpdateDutyBookIncidentVisibility')
            .withInitiatorUser(props.user)
            .withCondition(!!affectedRows)
            .withSeverity('Info')
            .record({
                event: event.name,
                incidentId,
            });

        return { success: true };
    });
}

const kUploadIncidentPhotoData = z.object({
    base64: z.string().min(1),
    mimeType: z.enum([ 'image/jpeg', 'image/png', 'image/webp' ]),
});

/**
 * Server action uploading a Full HD resized photo to a Duty Book incident.
 */
export async function uploadIncidentPhoto(
    eventSlug: string, teamSlug: string, incidentId: number, formData: unknown)
{
    return executeServerAction(formData, kUploadIncidentPhotoData, async (data, props) => {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'event.duty-book',
                operation: 'update',
            });

        if (!team.flags.enableDutyBook)
            notFound();

        const incidentExists = await db.selectFrom(tDutyBook)
            .where(tDutyBook.dutyBookId.equals(incidentId))
                .and(tDutyBook.dutyBookEventId.equals(event.id))
                .and(tDutyBook.dutyBookTeamId.equals(team.id))
                .and(tDutyBook.dutyBookDeleted.isNull())
            .selectCountAll()
            .executeSelectOne();

        if (!incidentExists)
            notFound();

        const buffer = Buffer.from(data.base64, 'base64');
        if (!buffer.byteLength || buffer.byteLength > kMaxPhotoBytes)
            return { success: false, error: 'Photos must be smaller than 2 MB after resizing.' };

        const fileId = await storeBlobData({
            bytes: buffer,
            mimeType: data.mimeType,
            type: kFileType.DutyBookPhoto,
            userId: props.user.id,
        });

        if (!fileId)
            return { success: false, error: 'Unable to store the uploaded photo.' };

        const maxOrder = await db.selectFrom(tDutyBookAttachments)
            .where(tDutyBookAttachments.dutyBookId.equals(incidentId))
                .and(tDutyBookAttachments.attachmentDeleted.isNull())
            .selectOneColumn(db.max(tDutyBookAttachments.attachmentOrder))
            .executeSelectNoneOrOne();

        await db.insertInto(tDutyBookAttachments)
            .values({
                dutyBookId: incidentId,
                fileId,
                attachmentOrder: (maxOrder ?? -1) + 1,
                attachmentPublic: 0,
            })
            .executeInsert();

        LogBuilder.for('UpdateDutyBookIncident')
            .withInitiatorUser(props.user)
            .withSeverity('Info')
            .record({
                event: event.name,
                incidentId,
            });

        return { refresh: true, success: true };
    });
}

const kToggleIncidentPhotoVisibilityData = z.object({
    attachmentId: z.number().int().positive(),
    public: z.boolean(),
});

/**
 * Server action updating whether a Duty Book photo is visible to all team volunteers or only the
 * uploader and leads with admin access.
 */
export async function toggleIncidentPhotoVisibility(
    eventSlug: string, teamSlug: string, incidentId: number, formData: unknown)
{
    return executeServerAction(
        formData, kToggleIncidentPhotoVisibilityData, async (data, props) =>
    {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'event.duty-book',
                operation: 'update',
            });

        if (!team.flags.enableDutyBook)
            notFound();

        const affectedRows = await db.update(tDutyBookAttachments)
            .set({
                attachmentPublic: data.public ? 1 : 0,
            })
            .where(tDutyBookAttachments.dutyBookAttachmentId.equals(data.attachmentId))
                .and(tDutyBookAttachments.dutyBookId.equals(incidentId))
                .and(tDutyBookAttachments.attachmentDeleted.isNull())
            .executeUpdate();

        LogBuilder.for('UpdateDutyBookIncident')
            .withInitiatorUser(props.user)
            .withCondition(!!affectedRows)
            .withSeverity('Info')
            .record({
                event: event.name,
                incidentId,
            });

        return { refresh: true, success: true };
    });
}

const kDeleteIncidentPhotoData = z.object({
    attachmentId: z.number().int().positive(),
});

/**
 * Server action soft-deleting a Duty Book photo attachment.
 */
export async function deleteIncidentPhoto(
    eventSlug: string, teamSlug: string, incidentId: number, formData: unknown)
{
    return executeServerAction(formData, kDeleteIncidentPhotoData, async (data, props) => {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'event.duty-book',
                operation: 'delete',
            });

        if (!team.flags.enableDutyBook)
            notFound();

        const affectedRows = await db.update(tDutyBookAttachments)
            .set({
                attachmentDeleted: db.currentZonedDateTime(),
            })
            .where(tDutyBookAttachments.dutyBookAttachmentId.equals(data.attachmentId))
                .and(tDutyBookAttachments.dutyBookId.equals(incidentId))
                .and(tDutyBookAttachments.attachmentDeleted.isNull())
            .executeUpdate();

        LogBuilder.for('UpdateDutyBookIncident')
            .withInitiatorUser(props.user)
            .withCondition(!!affectedRows)
            .withSeverity('Warning')
            .record({
                event: event.name,
                incidentId,
            });

        return { refresh: true, success: true };
    });
}
