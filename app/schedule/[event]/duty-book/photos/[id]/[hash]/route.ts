// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';
import type { NextRequest } from 'next/server';

import { getScheduleAccess } from '../../../../lib/access';
import { parsePositiveId } from '../../../../lib/format';
import db, { kFileType, tDutyBook, tDutyBookAttachments, tStorage } from '@lib/database';

/**
 * Serves an authenticated Duty Book photo attachment after verifying both parent incident access
 * and per-photo visibility (public, uploader, or admin Duty Book read access).
 */
export async function GET(
    _request: NextRequest,
    context: RouteContext<'/schedule/[event]/duty-book/photos/[id]/[hash]'>)
{
    const { event: eventSlug, hash, id } = await context.params;
    const incidentId = parsePositiveId(id);
    if (!incidentId || !hash)
        notFound();

    const scheduleContext = await getScheduleAccess(eventSlug);
    if (!scheduleContext)
        return new Response('Unauthorized', { status: 401 });

    const { access, event, eventState, user, volunteers } = scheduleContext;

    const attachment = await db.selectFrom(tDutyBookAttachments)
        .innerJoin(tDutyBook)
            .on(tDutyBook.dutyBookId.equals(tDutyBookAttachments.dutyBookId)
                .and(tDutyBook.dutyBookEventId.equals(event.id))
                .and(tDutyBook.dutyBookDeleted.isNull()))
        .innerJoin(tStorage)
            .on(tStorage.fileId.equals(tDutyBookAttachments.fileId)
                .and(tStorage.fileType.equals(kFileType.DutyBookPhoto)))
        .where(tDutyBookAttachments.dutyBookId.equals(incidentId)
            .and(tDutyBookAttachments.attachmentDeleted.isNull())
            .and(tStorage.fileHash.equals(hash)))
        .select({
            authorUserId: tDutyBook.dutyBookUserId,
            bytes: tStorage.fileData,
            hidden: tDutyBook.dutyBookHidden.isNotNull(),
            isPublic: tDutyBookAttachments.attachmentPublic,
            mimeType: tStorage.fileMimeType,
            teamId: tDutyBook.dutyBookTeamId,
        })
        .executeSelectNoneOrOne();

    if (!attachment || !volunteers.canSeeDutyBook(attachment.teamId))
        notFound();

    const isSelf = attachment.authorUserId === user.id;
    const canAccessIncident =
        isSelf || !attachment.hidden || volunteers.canReadHiddenDutyBook(attachment.teamId);

    if (!canAccessIncident)
        notFound();

    const team = eventState?.volunteers.getTeam(attachment.teamId);
    const hasAdminAccess = team
        ? access.can('event.duty-book', 'read', { event: event.slug, team: team.slug })
        : false;

    if (!attachment.isPublic && !isSelf && !hasAdminAccess)
        notFound();

    return new Response(attachment.bytes, {
        headers: {
            'Cache-Control': 'private, max-age=86400',
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Content-Type': attachment.mimeType,
            'X-Content-Type-Options': 'nosniff',
        },
    });
}
