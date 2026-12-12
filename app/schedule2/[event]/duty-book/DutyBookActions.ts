// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { executeServerAction } from '@lib/serverAction';
import { requireScheduleAccess } from '../lib/access';
import db, { tDutyBook, tDutyBookViewers } from '@lib/database';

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
            .where(tDutyBook.dutyBookId.equals(data.id))
                .and(tDutyBook.dutyBookEventId.equals(event.id))
                .and(tDutyBook.dutyBookDeleted.isNull())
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
