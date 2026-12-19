// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';
import { forbidden, notFound, unauthorized } from 'next/navigation';

import type { AccessControl, PermissionAccessCheck, PermissionSet } from '@lib/auth/access';
import type { AuthenticationContext, User, UserAuthenticationContext } from '@lib/auth';
import type { CachedEvent } from '@lib/cache';
import type { EventState } from '@lib/event';
import type { ScheduleTimeOffsetSource } from '@lib/DryRun';
import { VolunteerAccess } from './VolunteerAccess';
import { checkPermission } from '@lib/auth/access';
import { determineAvailabilityStatus } from '@lib/EnvironmentContext';
import { getAuthenticationContext, requireVolunteerAuthenticationWithEvent } from '@lib/auth';
import { getEvent } from '@lib/cache';
import { getEventState } from '@lib/event';
import { readScheduleDryRunState, resolveEffectiveScheduleTime } from '@lib/DryRun';
import { readUserSettings } from '@lib/UserSettings';
import { recordScheduleSeen } from '../scheduleLastSeen';

import { kAnyTeam } from '@lib/auth/access';

/**
 * Resolved authentication, event metadata, operational state, and access policy for the schedule
 * portal.
 */
export interface ScheduleAccessContext extends UserAuthenticationContext {
    currentTime: Temporal.ZonedDateTime;
    event: CachedEvent;
    eventState: EventState | undefined;
    globalDryRunTime?: Temporal.ZonedDateTime;
    hasTimeOffset: boolean;
    timeOffsetSource: ScheduleTimeOffsetSource;
    volunteers: VolunteerAccess;
}

/**
 * Options accepted by `requireScheduleAccess()`.
 */
interface ScheduleAccessOptions {
    ignoreAvailabilityWindow?: boolean;
    permission?: PermissionAccessCheck | PermissionSet;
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
function hasOpenPortalAvailabilityWindow(
    event: CachedEvent,
    eventState: EventState | undefined,
    memberTeams: ReadonlySet<string>,
    now: Temporal.ZonedDateTime): boolean
{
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
export function canAccessSchedulePortal(
    authenticationContext: Pick<UserAuthenticationContext, 'access' | 'events'>,
    event: CachedEvent,
    eventState: EventState | undefined,
    wallClockNow: Temporal.ZonedDateTime): boolean
{
    if (authenticationContext.access.can('event.schedule.access', { event: event.slug }))
        return true;

    const memberTeams = authenticationContext.events.get(event.slug);
    if (!memberTeams?.size)
        return false;

    return hasOpenPortalAvailabilityWindow(event, eventState, memberTeams, wallClockNow);
}

/**
 * Computes the effective portal clock from any per-user developer override and global dry-run
 * state.
 */
async function resolveScheduleClock(
    access: AccessControl,
    user: Pick<User, 'id'>,
    event: CachedEvent,
    wallClockNow: Temporal.ZonedDateTime): Promise<{
    currentTime: Temporal.ZonedDateTime;
    globalDryRunTime?: Temporal.ZonedDateTime;
    hasTimeOffset: boolean;
    timeOffsetSource: ScheduleTimeOffsetSource;
}> {
    const [ dryRun, userOffsetSeconds ] = await Promise.all([
        readScheduleDryRunState(),
        access.can('event.settings', { event: event.slug })
            ? readUserSettings(
                user.id, [ 'user-schedule-time-offset-seconds' ], /* disableFallback= */ true)
                .then(settings => settings['user-schedule-time-offset-seconds'])
            : Promise.resolve(undefined),
    ]);

    const resolved = resolveEffectiveScheduleTime({
        dryRun,
        timeZone: event.timeZone,
        userOffsetSeconds,
        wallClockNow,
    });

    return {
        ...resolved,
        hasTimeOffset: resolved.timeOffsetSource !== 'none',
    };
}

/**
 * Builds the `ScheduleAccessContext` for an already-authorized visitor, or returns `'forbidden'` if
 * the portal availability window is closed.
 */
async function buildScheduleAccessContext(
    authenticationContext: UserAuthenticationContext,
    event: CachedEvent,
    ignoreAvailabilityWindow: boolean): Promise<ScheduleAccessContext | undefined>
{
    const { access, user } = authenticationContext;
    const wallClockNow = Temporal.Now.zonedDateTimeISO();
    const [ eventState, { currentTime, globalDryRunTime, hasTimeOffset, timeOffsetSource } ] =
        await Promise.all([
            getEventState(event),
            resolveScheduleClock(access, user, event, wallClockNow),
        ]);

    if (!ignoreAvailabilityWindow &&
        !canAccessSchedulePortal(authenticationContext, event, eventState, wallClockNow))
    {
        return undefined;
    }

    if (!hasTimeOffset && eventState?.volunteers.getVolunteer(user.id))
        recordScheduleSeen(user.id, wallClockNow.epochMilliseconds);

    return {
        ...authenticationContext,
        currentTime,
        event,
        eventState,
        globalDryRunTime,
        hasTimeOffset,
        timeOffsetSource,
        volunteers: new VolunteerAccess(eventState, user.id, access, event.slug),
    };
}

const resolveScheduleAccessCached = cache(
    async (slug: string, ignoreAvailabilityWindow: boolean): Promise<ScheduleAccessResult> => {
        const [ authenticationContext, event ] = await Promise.all([
            getAuthenticationContext(),
            getEvent(slug),
        ]);
        if (!authenticationContext.user)
            return { status: 'unauthorized' };

        if (!event)
            return { status: 'not-found' };

        if (ignoreAvailabilityWindow &&
            !authenticationContext.access.can('event.visible', { event: event.slug }) &&
            !authenticationContext.access.can('event.schedule.access', { event: event.slug }) &&
            !authenticationContext.events.has(event.slug))
        {
            return { status: 'forbidden' };
        }

        const context = await buildScheduleAccessContext(
            authenticationContext, event, ignoreAvailabilityWindow);
        if (!context)
            return { status: 'forbidden' };

        return { context, status: 'ok' };
    });

/**
 * Request-cached resolver shared by `getScheduleAccess()` and `requireScheduleAccess()` so layout
 * chrome and page content never duplicate auth, `EventState`, or database lookups in the same
 * render.
 */
export function resolveScheduleAccess(
    slug: string, ignoreAvailabilityWindow = false): Promise<ScheduleAccessResult>
{
    return resolveScheduleAccessCached(slug, ignoreAvailabilityWindow);
}

const kAccessErrorStatus: Record<Exclude<ScheduleAccessResult['status'], 'ok'>, number> = {
    forbidden: 403,
    'not-found': 404,
    unauthorized: 401,
};

/**
 * Builds an uncached empty HTTP error response matching a failed `resolveScheduleAccess()` status.
 */
export function createScheduleAccessErrorResponse(
    status: Exclude<ScheduleAccessResult['status'], 'ok'>): Response
{
    return new Response(null, {
        status: kAccessErrorStatus[status],
        headers: { 'Cache-Control': 'private, no-store' },
    });
}

function isAuthenticationContext(value: unknown): value is AuthenticationContext {
    return typeof value === 'object' && value !== null && 'access' in value && 'user' in value;
}

/**
 * Non-throwing variant of `requireScheduleAccess()` for layout chrome (such as the desktop
 * sidebar) that should gracefully omit volunteer-only UI when the visitor cannot access the event.
 */
export async function getScheduleAccess(slug: string): Promise<ScheduleAccessContext | undefined> {
    const result = await resolveScheduleAccess(slug);
    return result.status === 'ok' ? result.context : undefined;
}

/**
 * Authenticates the current visitor, resolves the event by `slug` (or Server Action
 * `authenticationContext`), verifies schedule portal access (including availability windows unless
 * `ignoreAvailabilityWindow` is set), enforces optional RBAC permissions, and attaches the shared
 * `EventState` and `VolunteerAccess` policy.
 */
export async function requireScheduleAccess(
    slug: string,
    options?: ScheduleAccessOptions): Promise<ScheduleAccessContext>;
export async function requireScheduleAccess(
    authenticationContext: AuthenticationContext,
    eventSlug: string,
    options?: ScheduleAccessOptions): Promise<ScheduleAccessContext>;
export async function requireScheduleAccess(
    contextOrSlug: AuthenticationContext | string,
    slugOrOptions?: string | ScheduleAccessOptions,
    maybeOptions?: ScheduleAccessOptions): Promise<ScheduleAccessContext>
{
    let context: ScheduleAccessContext;
    let options: ScheduleAccessOptions | undefined;

    if (isAuthenticationContext(contextOrSlug)) {
        const eventSlug = slugOrOptions as string;
        options = maybeOptions;

        const authContext =
            await requireVolunteerAuthenticationWithEvent(contextOrSlug, eventSlug);
        const resolved = await buildScheduleAccessContext(
            authContext, authContext.event, !!options?.ignoreAvailabilityWindow);
        if (!resolved)
            forbidden();

        context = resolved;
    } else {
        options = slugOrOptions as ScheduleAccessOptions | undefined;

        const result = await resolveScheduleAccess(
            contextOrSlug, !!options?.ignoreAvailabilityWindow);
        switch (result.status) {
            case 'ok':
                context = result.context;
                break;
            case 'unauthorized':
                unauthorized();
            case 'not-found':
                notFound();
            case 'forbidden':
                forbidden();
        }
    }

    if (options?.permission && !checkPermission(context.access, options.permission, {
        event: context.event.slug,
        team: kAnyTeam,
    })) {
        forbidden();
    }

    return context;
}
