// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { requireScheduleAccess } from '../lib/access';
import db, { tDisplays, tDisplaysRequests, tUsers } from '@lib/database';

import { kDisplayHelpRequestStatus } from '@lib/database/Types';

/**
 * Minimum number of characters required when recording a help request closing reason.
 */
const kMinimumReasonLength = 5;

/**
 * Fetches the help request identified by `requestId` for `eventId`, or calls `notFound()` when no
 * matching request exists.
 */
async function fetchHelpRequest(eventId: number, requestId: number) {
    const acknowledgedUserJoin = tUsers.forUseInLeftJoinAs('auj');
    const closedUserJoin = tUsers.forUseInLeftJoinAs('cuj');

    const helpRequest = await db.selectFrom(tDisplaysRequests)
        .innerJoin(tDisplays)
            .on(tDisplays.displayId.equals(tDisplaysRequests.displayId))
        .leftJoin(acknowledgedUserJoin)
            .on(acknowledgedUserJoin.userId.equals(tDisplaysRequests.requestAcknowledgedBy))
        .leftJoin(closedUserJoin)
            .on(closedUserJoin.userId.equals(tDisplaysRequests.requestClosedBy))
        .where(tDisplaysRequests.requestId.equals(requestId))
            .and(tDisplaysRequests.requestEventId.equals(eventId))
        .select({
            acknowledgedBy: acknowledgedUserJoin.name,
            closedBy: closedUserJoin.name,
            display: tDisplays.displayLabel.valueWhenNull(tDisplays.displayIdentifier),
            displayId: tDisplays.displayId,
        })
        .executeSelectNoneOrOne();

    if (!helpRequest)
        notFound();

    return helpRequest;
}

/**
 * Zod schema describing the data required to acknowledge an open help request.
 */
const kAcknowledgeHelpRequestData = z.object({
    event: z.string().nonempty(),
    requestId: z.number().int().positive(),
});

/**
 * Server Action through which a volunteering lead acknowledges an open help request.
 */
export async function acknowledgeHelpRequest(formData: unknown) {
    return executeServerAction(formData, kAcknowledgeHelpRequestData, async (data, props) => {
        const { event, user } = await requireScheduleAccess(
            props.authenticationContext, data.event, { permission: 'event.help-requests' });

        const helpRequest = await fetchHelpRequest(event.id, data.requestId);
        if (!!helpRequest.closedBy) {
            return {
                error: `${helpRequest.closedBy} has already closed the request!`,
                success: false,
            };
        }

        if (!!helpRequest.acknowledgedBy) {
            return {
                error: `${helpRequest.acknowledgedBy} is already on their way!`,
                success: false,
            };
        }

        await db.transaction(async tx => {
            await tx.update(tDisplays)
                .set({
                    displayHelpRequestStatus: kDisplayHelpRequestStatus.Acknowledged,
                })
                .where(tDisplays.displayId.equals(helpRequest.displayId))
                .executeUpdate();

            await tx.update(tDisplaysRequests)
                .set({
                    requestAcknowledgedBy: user.id,
                    requestAcknowledgedDate: tx.currentZonedDateTime(),
                })
                .where(tDisplaysRequests.requestId.equals(data.requestId))
                .executeUpdate();
        });

        LogBuilder.for('UpdateHelpRequest')
            .withInitiatorUser(user)
            .withSeverity('Warning')
            .record({
                display: helpRequest.display,
                event: event.shortName,
                mutation: 'Acknowledged',
            });

        return { close: true, refresh: true, success: true };
    });
}

/**
 * Zod schema describing the data required to resolve and close an acknowledged help request.
 */
const kCloseHelpRequestData = z.object({
    event: z.string().nonempty(),
    reason: z.string().trim().min(
        kMinimumReasonLength,
        `The reason needs to be at least ${kMinimumReasonLength} characters long.`),
    requestId: z.number().int().positive(),
});

/**
 * Server Action through which a volunteering lead resolves and closes an acknowledged help request.
 */
export async function closeHelpRequest(formData: unknown) {
    return executeServerAction(formData, kCloseHelpRequestData, async (data, props) => {
        const { event, user } = await requireScheduleAccess(
            props.authenticationContext, data.event, { permission: 'event.help-requests' });

        const helpRequest = await fetchHelpRequest(event.id, data.requestId);
        if (!!helpRequest.closedBy) {
            return {
                error: `${helpRequest.closedBy} has already closed the request!`,
                success: false,
            };
        }

        if (!helpRequest.acknowledgedBy) {
            return {
                error: 'Please acknowledge this request before resolving it.',
                success: false,
            };
        }

        await db.transaction(async tx => {
            await tx.update(tDisplays)
                .set({
                    displayHelpRequestStatus: /* reset= */ null,
                })
                .where(tDisplays.displayId.equals(helpRequest.displayId))
                .executeUpdate();

            await tx.update(tDisplaysRequests)
                .set({
                    requestClosedBy: user.id,
                    requestClosedDate: tx.currentZonedDateTime(),
                    requestClosedReason: data.reason,
                })
                .where(tDisplaysRequests.requestId.equals(data.requestId))
                .executeUpdate();
        });

        LogBuilder.for('UpdateHelpRequest')
            .withInitiatorUser(user)
            .withSeverity('Warning')
            .record({
                display: helpRequest.display,
                event: event.shortName,
                mutation: 'Closed',
            });

        return { close: true, refresh: true, success: true };
    });
}
