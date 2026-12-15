// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { forbidden } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { requireScheduleAccess } from '../../lib/access';
import db, { tShifts } from '@lib/database';

/**
 * Zod schema describing the data accepted by `updateEventShiftInstructionsAction`.
 */
const kUpdateEventShiftInstructionsData = z.object({
    event: z.string().nonempty(),
    updates: z.array(z.object({
        description: z.string().max(10_000),
        shiftId: z.number().int().positive(),
    })).min(1).max(20),
});

/**
 * Server Action updating one or more shift descriptions (instructions) for an event. Each target
 * shift's owning team is authorized independently before any database write is executed.
 */
export async function updateEventShiftInstructionsAction(formData: unknown) {
    return executeServerAction(formData, kUpdateEventShiftInstructionsData, async (data, props) => {
        const { access, event, eventState } = await requireScheduleAccess(
            props.authenticationContext, data.event, { ignoreAvailabilityWindow: true });

        if (!eventState)
            forbidden();

        const authorizedUpdates: {
            description: string;
            shift: { id: number; name: string };
            team: { id: number; title: string };
        }[] = [];

        for (const update of data.updates) {
            const shift = eventState.shifts.getShift(update.shiftId);
            const team = shift ? eventState.volunteers.getTeam(shift.teamId) : undefined;
            if (!shift || !team)
                forbidden();

            const scope = { event: event.slug, team: team.slug };
            if (!access.can('volunteers.shifts', 'update', scope))
                forbidden();

            authorizedUpdates.push({
                description: update.description.trim(),
                shift,
                team,
            });
        }

        const updatedShifts: { shiftId: number; shiftName: string; teamTitle: string }[] = [];

        await db.transaction(async tx => {
            for (const { description, shift, team } of authorizedUpdates) {
                const affectedRows = await tx.update(tShifts)
                    .set({
                        shiftDescription: description.length ? description : null,
                    })
                    .where(tShifts.shiftId.equals(shift.id))
                        .and(tShifts.eventId.equals(event.id))
                        .and(tShifts.teamId.equals(team.id))
                        .and(tShifts.shiftDeleted.isNull())
                    .executeUpdate();

                if (affectedRows > 0) {
                    updatedShifts.push({
                        shiftId: shift.id,
                        shiftName: shift.name,
                        teamTitle: team.title,
                    });
                }
            }
        });

        for (const { shiftId, shiftName, teamTitle } of updatedShifts) {
            invalidateCache('event.shifts', { eventId: event.id, shiftId });
            LogBuilder.for('UpdateShift')
                .withInitiatorUser(props.user)
                .record({
                    event: event.shortName,
                    team: teamTitle,
                    shift: shiftName,
                });
        }

        return { success: true };
    });
}
