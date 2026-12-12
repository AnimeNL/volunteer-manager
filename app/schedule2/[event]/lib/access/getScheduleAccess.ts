// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';
import { forbidden, notFound, unauthorized } from 'next/navigation';

import type { AccessControl, PermissionAccessCheck, PermissionSet } from '@lib/auth/access';
import type { AuthenticationContext, User, UserAuthenticationContext } from '@lib/auth';
import type { CachedEvent } from '@lib/cache';
import type { EventState } from '@lib/event';
import { VolunteerAccess } from './VolunteerAccess';
import { determineAvailabilityStatus } from '@lib/EnvironmentContext';
import { executeAccessCheck } from '@lib/auth/access/PermissionCheck';
import { getAuthenticationContext, requireVolunteerAuthenticationWithEvent } from '@lib/auth';
import { getEvent } from '@lib/cache';
import { getEventState } from '@lib/event';
import { readUserSettings } from '@lib/UserSettings';

import { kAnyTeam } from '@lib/auth/access';

/**
 * Resolved authentication, event metadata, operational state, and access policy for the schedule
 * portal.
 */
export interface ScheduleAccessContext extends UserAuthenticationContext {
    currentTime: Temporal.ZonedDateTime;
    event: CachedEvent;
    eventState: EventState | undefined;
    hasTimeOffset: boolean;
    volunteers: VolunteerAccess;
}

/**
 * Options accepted by `requireScheduleAccess()`.
 */
export interface ScheduleAccessOptions {
    ignoreAvailabilityWindow?: boolean;
    permission?: PermissionAccessCheck | PermissionSet;
}

/**
 * Page props containing a route `event` slug parameter.
 */
type ScheduleEventProps = { params: Promise<{ event: string }> };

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
function canAccessSchedulePortal(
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
 * Computes the effective portal clock and whether a developer time offset is active.
 */
async function resolveScheduleClock(
    access: AccessControl,
    user: Pick<User, 'id'>,
    event: CachedEvent,
    wallClockNow: Temporal.ZonedDateTime): Promise<{
    currentTime: Temporal.ZonedDateTime;
    hasTimeOffset: boolean;
}> {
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
        currentTime: effectiveInstant.toZonedDateTimeISO(event.timeZone),
        hasTimeOffset,
    };
}

/**
 * Request-cached resolver shared by `getScheduleAccess()` and `requireScheduleAccess()` so layout
 * chrome and page content never duplicate auth, `EventState`, or database lookups in the same
 * render.
 */
export const resolveScheduleAccess = cache(
    async (slug: string, ignoreAvailabilityWindow = false): Promise<ScheduleAccessResult> => {
        const authenticationContext = await getAuthenticationContext();
        if (!authenticationContext.user)
            return { status: 'unauthorized' };

        const event = await getEvent(slug);
        if (!event)
            return { status: 'not-found' };

        const { access, user } = authenticationContext;
        const wallClockNow = Temporal.Now.zonedDateTimeISO();
        const eventState = await getEventState(event);

        if (!ignoreAvailabilityWindow &&
            !canAccessSchedulePortal(authenticationContext, event, eventState, wallClockNow))
        {
            return { status: 'forbidden' };
        }

        const { currentTime, hasTimeOffset } =
            await resolveScheduleClock(access, user, event, wallClockNow);

        return {
            status: 'ok',
            context: {
                ...authenticationContext,
                currentTime,
                event,
                eventState,
                hasTimeOffset,
                volunteers: new VolunteerAccess(eventState, user.id, access, event.slug),
            },
        };
    });

function isAuthenticationContext(value: unknown): value is AuthenticationContext {
    return typeof value === 'object' && value !== null && 'access' in value && 'user' in value;
}

function isPropsWithParams(value: unknown): value is ScheduleEventProps {
    return typeof value === 'object' && value !== null && 'params' in value;
}

function normalizeScheduleAccessOptions(
    optionsOrPermission?: PermissionAccessCheck | PermissionSet | ScheduleAccessOptions)
        : ScheduleAccessOptions
{
    if (!optionsOrPermission)
        return {};

    if (typeof optionsOrPermission === 'string' || 'type' in optionsOrPermission ||
        'operation' in optionsOrPermission || 'scope' in optionsOrPermission)
    {
        return { permission: optionsOrPermission };
    }

    if ('ignoreAvailabilityWindow' in optionsOrPermission)
        return optionsOrPermission;

    if ('permission' in optionsOrPermission) {
        if (typeof optionsOrPermission.permission === 'string')
            return { permission: optionsOrPermission as PermissionAccessCheck };

        return optionsOrPermission as ScheduleAccessOptions;
    }

    return {};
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
 * Authenticates the current visitor, resolves the event by `slug` (or page `props` / Server Action
 * `authenticationContext`), verifies schedule portal access (including availability windows unless
 * `ignoreAvailabilityWindow` is set), enforces optional RBAC permissions, and attaches the shared
 * `EventState` and `VolunteerAccess` policy.
 */
export async function requireScheduleAccess(
    propsOrSlug: ScheduleEventProps | string,
    optionsOrPermission?: PermissionAccessCheck | PermissionSet | ScheduleAccessOptions)
        : Promise<ScheduleAccessContext>;
export async function requireScheduleAccess(
    authenticationContext: AuthenticationContext,
    eventSlug: string,
    optionsOrPermission?: PermissionAccessCheck | PermissionSet | ScheduleAccessOptions)
        : Promise<ScheduleAccessContext>;
export async function requireScheduleAccess(
    contextOrPropsOrSlug: AuthenticationContext | ScheduleEventProps | string,
    slugOrOptionsOrPermission?:
        string | PermissionAccessCheck | PermissionSet | ScheduleAccessOptions,
    optionsOrPermission?: PermissionAccessCheck | PermissionSet | ScheduleAccessOptions)
        : Promise<ScheduleAccessContext>
{
    if (isAuthenticationContext(contextOrPropsOrSlug)) {
        const eventSlug = slugOrOptionsOrPermission as string;
        const options = normalizeScheduleAccessOptions(optionsOrPermission);

        const authContext =
            await requireVolunteerAuthenticationWithEvent(contextOrPropsOrSlug, eventSlug);
        const wallClockNow = Temporal.Now.zonedDateTimeISO();
        const eventState = await getEventState(authContext.event);

        if (!options.ignoreAvailabilityWindow &&
            !canAccessSchedulePortal(authContext, authContext.event, eventState, wallClockNow))
        {
            forbidden();
        }

        if (options.permission) {
            executeAccessCheck(authContext, options.permission, {
                event: authContext.event.slug,
                team: kAnyTeam,
            });
        }

        const { currentTime, hasTimeOffset } = await resolveScheduleClock(
            authContext.access, authContext.user, authContext.event, wallClockNow);

        return {
            ...authContext,
            currentTime,
            eventState,
            hasTimeOffset,
            volunteers: new VolunteerAccess(
                eventState, authContext.user.id, authContext.access, authContext.event.slug),
        };
    }

    const slug = isPropsWithParams(contextOrPropsOrSlug)
        ? (await contextOrPropsOrSlug.params).event
        : contextOrPropsOrSlug;
    const options = normalizeScheduleAccessOptions(
        slugOrOptionsOrPermission as
            PermissionAccessCheck | PermissionSet | ScheduleAccessOptions | undefined);

    const result = await resolveScheduleAccess(slug, options.ignoreAvailabilityWindow);
    switch (result.status) {
        case 'ok':
            if (options.permission) {
                executeAccessCheck(result.context, options.permission, {
                    event: result.context.event.slug,
                    team: kAnyTeam,
                });
            }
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
 * Temporary compatibility shim for Server Actions until Iteration 8 migrates them to
 * `requireScheduleAccess()`.
 */
export async function requireScheduleActionAccess(
    authenticationContext: AuthenticationContext,
    eventSlug: string): Promise<ScheduleAccessContext>
{
    return await requireScheduleAccess(authenticationContext, eventSlug);
}

/**
 * Temporary compatibility shim until Iteration 8 migrates all callers to `context.volunteers`.
 */
export interface VolunteerAccessContext {
    access: AccessControl;
    event: CachedEvent;
    user: Pick<User, 'id'>;
}

/**
 * Temporary compatibility shim until Iteration 8 migrates all callers to `context.volunteers`.
 */
export async function getVolunteerAccess(
    context: VolunteerAccessContext): Promise<VolunteerAccess>
{
    const eventState = await getEventState(context.event);
    return new VolunteerAccess(eventState, context.user.id, context.access, context.event.slug);
}
