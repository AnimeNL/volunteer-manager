// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';
import { forbidden, notFound, unauthorized } from 'next/navigation';

import type { AuthenticationContext, UserAuthenticationContext } from '@lib/auth';
import type { CachedEvent } from '@lib/cache';
import { determineAvailabilityStatus } from '@lib/EnvironmentContext';
import { getAuthenticationContext, requireVolunteerAuthenticationWithEvent } from '@lib/auth';
import { getEvent } from '@lib/cache';
import { getEventState } from '@lib/event';
import { readUserSettings } from '@lib/UserSettings';

/**
 * Resolved authentication, event metadata, and effective portal clock for the schedule portal.
 */
export interface ScheduleAccessContext extends UserAuthenticationContext {
    currentTime: Temporal.ZonedDateTime;
    event: CachedEvent;
    hasTimeOffset: boolean;
}

/**
 * Discriminated result returned by the request-cached schedule access resolver.
 */
type ScheduleAccessResult =
    | { context: ScheduleAccessContext; status: 'ok' }
    | { status: 'forbidden' | 'not-found' | 'unauthorized' };

/**
 * Verifies that at least one team in `memberTeams` is enabled for `event` and has an active
 * portal publication window at `now`.
 */
async function hasOpenPortalAvailabilityWindow(
    event: CachedEvent,
    memberTeams: ReadonlySet<string>,
    now: Temporal.ZonedDateTime): Promise<boolean>
{
    const eventState = await getEventState(event);
    return eventState?.volunteers.getTeams().some(team =>
        memberTeams.has(team.slug) &&
        determineAvailabilityStatus(now, event.endTime, {
            start: team.portalStart,
            end: team.portalEnd,
            override: false,
        }) === 'active') ?? false;
}

/**
 * Returns whether the visitor identified by `authenticationContext` can access the schedule portal
 * for `event` at `wallClockNow`, either via `event.schedule.access` or an open team portal window.
 */
async function canAccessSchedulePortal(
    authenticationContext: Pick<UserAuthenticationContext, 'access' | 'events'>,
    event: CachedEvent,
    wallClockNow: Temporal.ZonedDateTime): Promise<boolean>
{
    if (authenticationContext.access.can('event.schedule.access', { event: event.slug }))
        return true;

    const memberTeams = authenticationContext.events.get(event.slug);
    if (!memberTeams?.size)
        return false;

    return await hasOpenPortalAvailabilityWindow(event, memberTeams, wallClockNow);
}

/**
 * Request-cached resolver shared by `getScheduleAccess()` and `requireScheduleAccess()` so layout
 * chrome and page content never duplicate auth or database lookups in the same render.
 */
export const resolveScheduleAccess = cache(
    async (slug: string): Promise<ScheduleAccessResult> => {
        const authenticationContext = await getAuthenticationContext();
        if (!authenticationContext.user)
            return { status: 'unauthorized' };

        const event = await getEvent(slug);
        if (!event)
            return { status: 'not-found' };

        const { access, user } = authenticationContext;
        const wallClockNow = Temporal.Now.zonedDateTimeISO();

        if (!await canAccessSchedulePortal(authenticationContext, event, wallClockNow))
            return { status: 'forbidden' };

        const configuredOffset = access.can('event.settings', { event: event.slug })
            ? (await readUserSettings(
                user.id, [ 'user-schedule-time-offset-seconds' ], /* disableFallback= */ true))
                ['user-schedule-time-offset-seconds']
            : undefined;
        const hasTimeOffset = typeof configuredOffset === 'number';
        const effectiveInstant = configuredOffset
            ? wallClockNow.toInstant().add({ seconds: configuredOffset })
            : wallClockNow.toInstant();

        return {
            status: 'ok',
            context: {
                ...authenticationContext,
                currentTime: effectiveInstant.toZonedDateTimeISO(event.timeZone),
                event,
                hasTimeOffset,
            },
        };
    });

/**
 * Non-throwing variant of `requireScheduleAccess()` for layout chrome (such as the desktop
 * sidebar) that should gracefully omit volunteer-only UI when the visitor cannot access the event.
 */
export async function getScheduleAccess(slug: string): Promise<ScheduleAccessContext | undefined> {
    const result = await resolveScheduleAccess(slug);
    return result.status === 'ok' ? result.context : undefined;
}

/**
 * Authenticates the current visitor, resolves the event by `slug`, verifies schedule portal access
 * (including availability windows), and computes the effective portal time in the event's timezone.
 */
export async function requireScheduleAccess(slug: string): Promise<ScheduleAccessContext> {
    const result = await resolveScheduleAccess(slug);
    switch (result.status) {
        case 'ok':
            return result.context;
        case 'unauthorized':
            unauthorized();
        case 'not-found':
            notFound();
        case 'forbidden':
            forbidden();
    }
}

/**
 * Authenticates a schedule Server Action caller for `eventSlug`, enforcing both volunteer event
 * membership and an active portal availability window (unless `event.schedule.access` is granted).
 */
export async function requireScheduleActionAccess(
    authenticationContext: AuthenticationContext,
    eventSlug: string): Promise<UserAuthenticationContext & { event: CachedEvent }>
{
    const result = await requireVolunteerAuthenticationWithEvent(authenticationContext, eventSlug);
    const hasPortalAccess = await canAccessSchedulePortal(
        result, result.event, Temporal.Now.zonedDateTimeISO());
    if (!hasPortalAccess)
        forbidden();

    return result;
}
