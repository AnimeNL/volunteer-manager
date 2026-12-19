// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { Publish } from '@lib/subscriptions';
import { VolunteerTicketManager } from '@app/admin/lib/VolunteerTicketManager';
import { executeServerAction, kNoDataRequired } from '@lib/serverAction';
import { getTeam, invalidateCache } from '@lib/cache';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import { selectMenuSectionForUser } from '@app/admin/layout/NavigationMenuState';
import { sendOptionalCommunication } from '@app/admin/components/CommunicationDialog/sendCommunication';
import db, { tTeams, tTeamsRoles, tUsers, tUsersEvents, tUsersEventsPreferencesAvailability,
    tUsersEventsPreferencesParticipation } from '@lib/database';

import { kRegistrationStatus, kShirtFit, kShirtSize, kSubscriptionType } from '@lib/database';
import { kServiceHoursProperty, kServiceTimingProperty } from '@app/(registration)/registration/[slug]/application/ApplicationActions';

/**
 * Server action through which an application can be "claimed", marking it as being in progress so
 * that other people don't accidentally pick up the same application.
 */
export async function claimApplication(
    eventSlug: string, teamSlug: string, userId: number, formData: unknown)
{
    return executeServerAction(formData, kNoDataRequired, async (data, props) => {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.participation',
                operation: 'update',
            });

        const existingClaim = await db.selectFrom(tUsersEvents)
            .where(tUsersEvents.userId.equals(userId)
                .and(tUsersEvents.eventId.equals(event.id))
                .and(tUsersEvents.teamId.equals(team.id)))
            .select({
                registrationOwnerId: tUsersEvents.registrationOwnerId,
            })
            .executeSelectNoneOrOne();

        if (!existingClaim)
            notFound();

        const isClaimed = !!existingClaim.registrationOwnerId;

        const affectedRows = await db.update(tUsersEvents)
            .set({
                registrationOwnerId: isClaimed ? null : props.user.id,
            })
            .where(tUsersEvents.userId.equals(userId)
                .and(tUsersEvents.eventId.equals(event.id))
                .and(tUsersEvents.teamId.equals(team.id)))
            .executeUpdate();

        LogBuilder.for(isClaimed ? 'ReleaseApplication' : 'ClaimApplication')
            .withCondition(!!affectedRows)
            .withSeverity('Warning')
            .withInitiatorUser(props.user)
            .withAffectedUser(userId)
            .record({
                event: event.shortName,
                team: team.name,
            });

        return {
            success: true,
            close: true,
            refresh: true,
            message: `The application has been ${isClaimed ? 'released' : 'claimed'}`,
        };
    });
}

/**
 * Zod type that describes the data required to decide an application.
 */
const kDecideApplicationData = z.object({
    approved: z.boolean(),
    userId: z.number().int().positive(),
    subject: z.string().optional(),
    message: z.string().optional(),
});

/**
 * Server action that should be called when a decision regarding an application has been made. The
 * `approved` boolean indicates whether the application was approved or not.
 */
export async function decideApplication(
    eventSlug: string, teamSlug: string, approved: boolean, userId: number,
    subject?: string, message?: string)
{
    return executeServerAction(
        { approved, userId, subject, message }, kDecideApplicationData, async (data, props) =>
    {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.participation',
                operation: 'update',
            });

        const existingApplication = await db.selectFrom(tUsersEvents)
            .where(tUsersEvents.userId.equals(data.userId)
                .and(tUsersEvents.eventId.equals(event.id))
                .and(tUsersEvents.teamId.equals(team.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Registered)))
            .selectCountAll()
            .executeSelectOne();

        if (!existingApplication)
            notFound();

        const isSilent = !await sendOptionalCommunication(props.access, {
            sender: props.user,
            recipient: data.userId,
            subject: data.subject,
            message: data.message,
            metadata: {
                eventId: event.id,
                teamId: team.id,
                promptId: data.approved ? 'application-approved' : 'application-rejected',
            },
        });

        const affectedRows = await db.update(tUsersEvents)
            .set({
                registrationStatus:
                    data.approved ? kRegistrationStatus.Accepted
                                  : kRegistrationStatus.Rejected
            })
            .where(tUsersEvents.userId.equals(data.userId)
                .and(tUsersEvents.eventId.equals(event.id))
                .and(tUsersEvents.teamId.equals(team.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Registered)))
            .executeUpdate();

        if (affectedRows) {
            if (data.approved) {
                invalidateCache('event.volunteer.membership', {
                    eventId: event.id,
                    userId: data.userId,
                });

                const ticketManager = new VolunteerTicketManager(event);
                await ticketManager.maybeAutoGrant(data.userId, props.user.id);
                await selectMenuSectionForUser(
                    data.userId, 'events', `${event.slug}-${team.slug}`);
            } else {
                invalidateCache('user.auth', { userId: data.userId });
            }
        }

        LogBuilder.for('DecideApplication')
            .withCondition(!!affectedRows)
            .withSeverity('Warning')
            .withInitiatorUser(props.user)
            .withAffectedUser(data.userId)
            .record({
                event: event.shortName,
                team: team.title,
                verdict: data.approved ? 'Accepted' : 'Rejected',
            });

        return {
            success: true,
            refresh: true,
            message: data.approved
                ? isSilent ? 'The application has been approved silently.'
                           : 'The e-mail has been sent and the application has been approved.'
                : isSilent ? 'The application has been rejected silently.'
                           : 'The e-mail has been sent and the application has been rejected.',
        };
    });
}

/**
 * Zod type that describes the data required to create a new application.
 */
const kCreateApplicationData = z.object({
    userId: z.number(),
    includeCreditReel: z.boolean(),
    includeSocialMedia: z.boolean(),
    tshirtSize: z.enum(kShirtSize),
    tshirtFit: z.enum(kShirtFit),
    serviceHours: kServiceHoursProperty,
    serviceTiming: kServiceTimingProperty,
    preferences: z.string().optional(),
});

/**
 * Server action that should be called when a new application should be created.
 */
export async function createApplication(eventSlug: string, teamSlug: string, formData: unknown) {
    return executeServerAction(formData, kCreateApplicationData, async (data, props) => {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.participation',
                operation: 'create',
            });

        const teamInfo = await db.selectFrom(tTeams)
            .innerJoin(tTeamsRoles)
                .on(tTeamsRoles.teamId.equals(tTeams.teamId)
                    .and(tTeamsRoles.roleDefault.equals(true)))
            .where(tTeams.teamId.equals(team.id))
            .select({
                roleId: tTeamsRoles.roleId,
            })
            .executeSelectNoneOrOne();

        if (!teamInfo)
            return { success: false, error: 'Unable to identify the appropriate team role…' };

        const existingApplication = await db.selectFrom(tUsersEvents)
            .where(tUsersEvents.userId.equals(data.userId)
                .and(tUsersEvents.eventId.equals(event.id))
                .and(tUsersEvents.teamId.equals(team.id)))
            .selectCountAll()
            .executeSelectNoneOrOne() ?? 0;

        if (existingApplication > 0)
            return { success: false, error: 'This volunteer already has an active application…' };

        const [ availabilityTimingStart, availabilityTimingEnd ] =
            data.serviceTiming.split('-').map(v => parseInt(v, 10));

        await db.transaction(async tx => {
            await tx.insertInto(tUsersEvents)
                .set({
                    userId: data.userId,
                    eventId: event.id,
                    teamId: team.id,
                    roleId: teamInfo.roleId,
                    registrationDate: tx.currentZonedDateTime(),
                    registrationStatus: kRegistrationStatus.Registered,
                })
                .executeInsert();

            await tx.update(tUsersEventsPreferencesAvailability)
                .set({
                    preferenceVersionIsLatest: false,
                })
                .where(tUsersEventsPreferencesAvailability.userId.equals(data.userId)
                    .and(tUsersEventsPreferencesAvailability.eventId.equals(event.id))
                    .and(tUsersEventsPreferencesAvailability.teamId.equals(team.id))
                    .and(tUsersEventsPreferencesAvailability.preferenceVersionIsLatest.equals(true)))
                .executeUpdate();

            await tx.insertInto(tUsersEventsPreferencesAvailability)
                .set({
                    userId: data.userId,
                    eventId: event.id,
                    teamId: team.id,
                    preferenceVersion: tx.currentZonedDateTime(),
                    preferenceVersionIsLatest: true,
                    preferenceVersionUserId: props.user!.id,
                    availabilityFullyAvailable: true,
                    availabilityHours: parseInt(data.serviceHours, 10),
                    availabilityTimingStart, availabilityTimingEnd,
                    availabilityRemarks: data.preferences,
                })
                .executeInsert();

            await tx.update(tUsersEventsPreferencesParticipation)
                .set({
                    preferenceVersionIsLatest: false,
                })
                .where(tUsersEventsPreferencesParticipation.userId.equals(data.userId)
                    .and(tUsersEventsPreferencesParticipation.eventId.equals(event.id))
                    .and(tUsersEventsPreferencesParticipation.preferenceVersionIsLatest.equals(
                        true)))
                .executeUpdate();

            await tx.insertInto(tUsersEventsPreferencesParticipation)
                .set({
                    userId: data.userId,
                    eventId: event.id,
                    preferenceVersion: tx.currentZonedDateTime(),
                    preferenceVersionIsLatest: true,
                    preferenceVersionUserId: props.user.id,
                    participationIncludeCreditReel: data.includeCreditReel,
                    participationIncludeSocialMedia: data.includeSocialMedia,
                    participationTshirtFit: data.tshirtFit,
                    participationTshirtSize: data.tshirtSize,
                })
                .executeInsert();
        });

        LogBuilder.for('CreateApplication')
            .withSeverity('Warning')
            .withInitiatorUser(props.user)
            .withAffectedUser(data.userId)
            .record({
                event: event.shortName,
                team: team.name,
            });

        return {
            success: true,
            refresh: true,
        };
    });
}

/**
 * Zod type that describes the data required to move an application.
 */
const kMoveApplicationData = z.object({
    team: z.string(),
});

/**
 * Server action that should be called when an application should be moved to another team.
 */
export async function moveApplication(
    eventSlug: string, teamSlug: string, userId: number, formData: unknown)
{
    return executeServerAction(formData, kMoveApplicationData, async (data, props) => {
        const { event, team: currentTeam } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.participation',
                operation: 'update',
            });

        const targetTeam = await getTeam(data.team);
        if (!targetTeam)
            notFound();

        const existingApplication = await db.selectFrom(tUsersEvents)
            .where(tUsersEvents.userId.equals(userId)
                .and(tUsersEvents.eventId.equals(event.id))
                .and(tUsersEvents.teamId.equals(targetTeam.id)))
            .selectCountAll()
            .executeSelectOne();

        if (!!existingApplication)
            return { success: false, error: 'They are already participating in that team…' };

        const affectedRows = await db.update(tUsersEvents)
            .set({
                teamId: targetTeam.id
            })
            .where(tUsersEvents.userId.equals(userId)
                .and(tUsersEvents.eventId.equals(event.id))
                .and(tUsersEvents.teamId.equals(currentTeam.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Registered)))
            .executeUpdate();

        if (!affectedRows)
            return { success: false, error: 'Unable to move the application in the database…' };

        invalidateCache('user.auth', { userId });

        const targetUserName = await db.selectFrom(tUsers)
            .where(tUsers.userId.equals(userId))
            .selectOneColumn(tUsers.name)
            .executeSelectNoneOrOne();

        if (!targetUserName)
            notFound();

        await Publish({
            type: kSubscriptionType.Application,
            typeId: targetTeam.id,
            sourceUserId: userId,
            message: {
                userId: userId,
                name: targetUserName,
                event: event.shortName,
                eventSlug: event.slug,
                teamEnvironment: targetTeam.domain,
                teamName: targetTeam.title,
                teamSlug: targetTeam.slug,
                teamTitle: targetTeam.name,
            },
        });

        LogBuilder.for('MoveApplication')
            .withSeverity('Warning')
            .withInitiatorUser(props.user)
            .withAffectedUser(userId)
            .record({
                team: targetTeam.title,
            });

        return { success: true, refresh: true };
    });
}

/**
 * Server action that should be called when a previously rejected application should be reconsidered
 */
export async function reconsiderApplication(
    eventSlug: string, teamSlug: string, userId: number, formData: unknown)
{
    return executeServerAction(formData, kNoDataRequired, async (data, props) => {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.participation',
                operation: 'create',
            });

        const affectedRows = await db.update(tUsersEvents)
            .set({
                registrationStatus: kRegistrationStatus.Registered
            })
            .where(tUsersEvents.userId.equals(userId)
                .and(tUsersEvents.eventId.equals(event.id))
                .and(tUsersEvents.teamId.equals(team.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Rejected)))
            .executeUpdate();

        if (affectedRows)
            invalidateCache('user.auth', { userId });

        LogBuilder.for('ReconsiderApplication')
            .withCondition(!!affectedRows)
            .withSeverity('Warning')
            .withInitiatorUser(props.user)
            .withAffectedUser(userId)
            .record({
                event: event.shortName,
                team: team.title,
            });

        return { success: true };
    });
}
