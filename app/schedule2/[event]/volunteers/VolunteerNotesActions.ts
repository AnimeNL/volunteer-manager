// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { requireVolunteerAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { tUsersEvents } from '@lib/database';

import { kRegistrationStatus } from '@lib/database/Types';

/**
 * Zod schema describing the data accepted by `updateVolunteerNotesAction`.
 */
const kUpdateVolunteerNotesData = z.object({
    event: z.string().nonempty(),
    updates: z.array(z.object({
        notes: z.string(),
        team: z.string().nonempty(),
    })).min(1),
    userId: z.number().int().positive(),
});

/**
 * Server Action updating one or more team-scoped participation notes for a volunteer. Each target
 * team is authorized independently before any database write is executed. Deliberately bypasses
 * the portal availability window so team leads can update participation notes before the event.
 */
export async function updateVolunteerNotesAction(formData: unknown) {
    return executeServerAction(formData, kUpdateVolunteerNotesData, async (data, props) => {
        const authorizedUpdates = [];
        for (const update of data.updates) {
            const { event, team } = await requireVolunteerAuthenticationWithEventAndTeam(
                props.authenticationContext, data.event, update.team, {
                    permission: 'volunteers.participation',
                    operation: 'update',
                });

            authorizedUpdates.push({
                event,
                notes: update.notes.trim(),
                team,
            });
        }

        const dbInstance = db;
        let totalAffectedRows = 0;

        for (const { event, notes, team } of authorizedUpdates) {
            const affectedRows = await dbInstance.update(tUsersEvents)
                .set({
                    registrationNotes: notes.length ? notes : null,
                })
                .where(tUsersEvents.eventId.equals(event.id))
                    .and(tUsersEvents.userId.equals(data.userId))
                    .and(tUsersEvents.teamId.equals(team.id))
                    .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted))
                .executeUpdate();

            totalAffectedRows += affectedRows;

            LogBuilder.for('UpdateVolunteerNotes')
                .withCondition(!!affectedRows)
                .withInitiatorUser(props.user)
                .withAffectedUser(data.userId)
                .record({
                    event: event.shortName,
                    team: team.title,
                });
        }

        if (totalAffectedRows > 0) {
            invalidateCache('event.volunteer', {
                eventId: authorizedUpdates[0].event.id,
                userId: data.userId,
            });
        }

        return { success: true };
    });
}
