// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { requireScheduleAccess } from '../lib/access';
import db, { tDisplays, tDisplaysRequests, tUsers } from '@lib/database';

import { kDisplayHelpRequestStatus } from '@lib/database';

/**
 * Minimum and maximum number of characters allowed when recording a help request closing reason.
 */
const kMinimumReasonLength = 5;
const kMaximumReasonLength = 10 * 1024;

/**
 * Zod schema describing either an acknowledge or resolve mutation for a display help request.
 */
const kUpdateHelpRequestData = z.discriminatedUnion('mutation', [
    z.object({
        event: z.string().nonempty(),
        mutation: z.literal('acknowledge'),
        requestId: z.number().int().positive(),
    }),
    z.object({
        event: z.string().nonempty(),
        mutation: z.literal('close'),
        reason: z.string().trim()
            .min(
                kMinimumReasonLength,
                `The reason needs to be at least ${kMinimumReasonLength} characters long.`)
            .max(
                kMaximumReasonLength,
                `The reason cannot exceed ${kMaximumReasonLength} characters.`),
        requestId: z.number().int().positive(),
    }),
]);

/**
 * Server Action through which a volunteering lead acknowledges or resolves a display help request.
 */
export async function updateHelpRequest(formData: unknown) {
    return executeServerAction(formData, kUpdateHelpRequestData, async (data, props) => {
        const { event, user } = await requireScheduleAccess(
            props.authenticationContext, data.event, { permission: 'event.help-requests' });

        const acknowledgedUserJoin = tUsers.forUseInLeftJoinAs('auj');
        const closedUserJoin = tUsers.forUseInLeftJoinAs('cuj');

        const result = await db.transaction(async tx => {
            const helpRequest = await tx.selectFrom(tDisplaysRequests)
                .innerJoin(tDisplays)
                    .on(tDisplays.displayId.equals(tDisplaysRequests.displayId))
                .leftJoin(acknowledgedUserJoin)
                    .on(acknowledgedUserJoin.userId.equals(tDisplaysRequests.requestAcknowledgedBy))
                .leftJoin(closedUserJoin)
                    .on(closedUserJoin.userId.equals(tDisplaysRequests.requestClosedBy))
                .where(tDisplaysRequests.requestId.equals(data.requestId)
                    .and(tDisplaysRequests.requestEventId.equals(event.id)))
                .select({
                    acknowledgedBy: acknowledgedUserJoin.name,
                    closedBy: closedUserJoin.name,
                    display: tDisplays.displayLabel.valueWhenNull(tDisplays.displayIdentifier),
                    displayId: tDisplays.displayId,
                })
                .executeSelectNoneOrOne();

            if (!helpRequest)
                return { status: 'not-found' as const };

            if (!!helpRequest.closedBy) {
                return {
                    error: `${helpRequest.closedBy} has already closed the request!`,
                    status: 'error' as const,
                };
            }

            if (data.mutation === 'acknowledge') {
                if (!!helpRequest.acknowledgedBy) {
                    return {
                        error: `${helpRequest.acknowledgedBy} is already on their way!`,
                        status: 'error' as const,
                    };
                }

                const updated = await tx.update(tDisplaysRequests)
                    .set({
                        requestAcknowledgedBy: user.id,
                        requestAcknowledgedDate: tx.currentZonedDateTime(),
                    })
                    .where(tDisplaysRequests.requestId.equals(data.requestId)
                        .and(tDisplaysRequests.requestAcknowledgedBy.isNull())
                        .and(tDisplaysRequests.requestClosedBy.isNull()))
                    .executeUpdate();

                if (!updated) {
                    return {
                        error: 'Someone else is already on their way!',
                        status: 'error' as const,
                    };
                }

                await tx.update(tDisplays)
                    .set({ displayHelpRequestStatus: kDisplayHelpRequestStatus.Acknowledged })
                    .where(tDisplays.displayId.equals(helpRequest.displayId))
                    .executeUpdate();
            } else {
                const now = tx.currentZonedDateTime();
                const updated = !helpRequest.acknowledgedBy
                    ? await tx.update(tDisplaysRequests)
                        .set({
                            requestAcknowledgedBy: user.id,
                            requestAcknowledgedDate: now,
                            requestClosedBy: user.id,
                            requestClosedDate: now,
                            requestClosedReason: data.reason,
                        })
                        .where(tDisplaysRequests.requestId.equals(data.requestId)
                            .and(tDisplaysRequests.requestAcknowledgedBy.isNull())
                            .and(tDisplaysRequests.requestClosedBy.isNull()))
                        .executeUpdate()
                    : await tx.update(tDisplaysRequests)
                        .set({
                            requestClosedBy: user.id,
                            requestClosedDate: now,
                            requestClosedReason: data.reason,
                        })
                        .where(tDisplaysRequests.requestId.equals(data.requestId)
                            .and(tDisplaysRequests.requestClosedBy.isNull()))
                        .executeUpdate();

                if (!updated) {
                    return {
                        error: 'Someone else has already claimed or closed this request!',
                        status: 'error' as const,
                    };
                }

                await tx.update(tDisplays)
                    .set({ displayHelpRequestStatus: /* reset= */ null })
                    .where(tDisplays.displayId.equals(helpRequest.displayId))
                    .executeUpdate();
            }

            return { display: helpRequest.display, status: 'ok' as const };
        });

        if (result.status === 'not-found')
            notFound();

        if (result.status === 'error')
            return { error: result.error, success: false };

        LogBuilder.for('UpdateHelpRequest')
            .withInitiatorUser(user)
            .withSeverity('Warning')
            .record({
                display: result.display,
                event: event.shortName,
                mutation: data.mutation === 'acknowledge' ? 'Acknowledged' : 'Closed',
            });

        return { close: true, refresh: true, success: true };
    });
}
