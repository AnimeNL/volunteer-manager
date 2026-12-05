// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { forbidden } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { getEventState } from '@lib/event';
import { getVolunteerAccess } from '../lib/access';
import { invalidateCache } from '@lib/cache';
import { requireVolunteerAuthenticationWithEvent } from '@lib/auth';
import db, { tUsersEvents } from '@lib/database';

import { kRegistrationStatus } from '@lib/database/Types';

/**
 * Zod schema describing the data accepted by `updateVolunteerNotesAction`.
 */
const kUpdateVolunteerNotesData = z.object({
    event: z.string().nonempty(),
    updates: z.array(z.object({
        notes: z.string().max(10_000),
        team: z.string().nonempty(),
    })).min(1).max(20),
    userId: z.number().int().positive(),
});

/**
 * Server Action updating one or more team-scoped participation notes for a volunteer. Each target
 * team is authorized independently before any database write is executed. Deliberately bypasses
 * the portal availability window so team leads can update participation notes before the event.
 */
export async function updateVolunteerNotesAction(formData: unknown) {
    return executeServerAction(formData, kUpdateVolunteerNotesData, async (data, props) => {
        const authContext = await requireVolunteerAuthenticationWithEvent(
            props.authenticationContext, data.event);
        const { event } = authContext;

        const [ eventState, volunteerAccess ] = await Promise.all([
            getEventState(event),
            getVolunteerAccess(authContext),
        ]);

        const accessResult = volunteerAccess.queryVolunteer(data.userId);
        if (!eventState || accessResult?.level !== 'full')
            forbidden();

        const authorizedUpdates: { notes: string; team: { id: number; title: string } }[] = [];
        for (const update of data.updates) {
            const team = eventState.volunteers.getTeam(update.team);
            if (!team || !accessResult.editableNoteTeamIds.has(team.id))
                forbidden();

            authorizedUpdates.push({
                notes: update.notes.trim(),
                team,
            });
        }

        const updatedTeams: string[] = [];

        await db.transaction(async tx => {
            for (const { notes, team } of authorizedUpdates) {
                const affectedRows = await tx.update(tUsersEvents)
                    .set({
                        registrationNotes: notes.length ? notes : null,
                    })
                    .where(tUsersEvents.eventId.equals(event.id))
                        .and(tUsersEvents.userId.equals(data.userId))
                        .and(tUsersEvents.teamId.equals(team.id))
                        .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted))
                    .executeUpdate();

                if (affectedRows > 0)
                    updatedTeams.push(team.title);
            }
        });

        for (const team of updatedTeams) {
            LogBuilder.for('UpdateVolunteerNotes')
                .withInitiatorUser(props.user)
                .withAffectedUser(data.userId)
                .record({
                    event: event.shortName,
                    team,
                });
        }

        if (updatedTeams.length > 0) {
            invalidateCache('event.volunteer', {
                eventId: event.id,
                userId: data.userId,
            });
        }

        return { success: true };
    });
}
