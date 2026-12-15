// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { executeServerAction } from '@lib/serverAction';
import { markScheduleSeen } from '../lib/scheduleLastSeen';
import { requireScheduleAccess } from '../lib/access';

/**
 * Zod schema describing the payload accepted by `muteUnseenShiftWarning`.
 */
const kMuteUnseenShiftWarningData = z.object({
    event: z.string().nonempty(),
    userId: z.number().int().positive(),
});

/**
 * Server Action allowing a team lead to mute the unseen-schedule warning for a volunteer in a team
 * they lead, hiding the warning for all leads during the configured threshold window.
 */
export async function muteUnseenShiftWarning(formData: unknown) {
    return executeServerAction(formData, kMuteUnseenShiftWarningData, async (data, props) => {
        const { currentTime, eventState, hasTimeOffset, volunteers } = await requireScheduleAccess(
            props.authenticationContext, data.event);

        const target = eventState?.volunteers.getVolunteer(data.userId);
        const isLedVolunteer = !!target && (
            target.participations.some(participation => volunteers.isTeamLead(participation.teamId)) ||
            eventState!.shifts.getAssignmentsForVolunteer(data.userId)
                .some(assignment => volunteers.isTeamLead(assignment.teamId))
        );

        if (!isLedVolunteer) {
            return {
                success: false,
                error: 'You do not have permission to mute warnings for this volunteer.',
            };
        }

        await markScheduleSeen(data.userId, currentTime.epochMilliseconds, {
            dryRun: hasTimeOffset,
        });
        return { close: true, refresh: true, success: true };
    });
}
