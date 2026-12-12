// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { AccessControl } from '@lib/auth/access';
import type { CachedEvent } from '@lib/cache';
import type { EventState, EventStateAtTime, EventTeam, VolunteerStateAtTime } from '@lib/event';
import { VolunteerAccess } from '../lib/access';
import { formatDate } from '@lib/Temporal';
import { getEventState } from '@lib/event';
import { getLogicalDate, resolveTimeWithLogicalDay, toEventTime } from '../lib/programTime';

/**
 * Individual volunteer entry displayed in a team roster.
 */
export interface VolunteerSummary {
    /**
     * Name of the shift the volunteer is currently performing, if any.
     */
    activeShift?: string;

    /**
     * Optional avatar image URL.
     */
    avatar?: string;

    /**
     * Unique volunteer user ID used for `/volunteers/[id]` links.
     */
    id: number;

    /**
     * Whether the volunteer's active shift is a Backup shift (available to help).
     */
    isBackup?: boolean;

    /**
     * Full display name of the volunteer.
     */
    name: string;

    /**
     * Assigned role name (e.g. "Steward", "Senior Steward", "Staff").
     */
    role: string;

    /**
     * Whether the assigned role represents team leadership or senior staff.
     */
    roleLeader?: boolean;

    /**
     * Formatted local return time (`HH:mm` or `ddd HH:mm`), or `'indefinite'` when the volunteer is
     * not expected to return during the event. Omitted when the volunteer is available.
     */
    unavailableUntil?: string;
}

/**
 * Team summary displayed on the `/volunteers` hub page.
 */
export interface VolunteerTeamSummary {
    /**
     * Number of volunteers currently on shift (including Backup shifts).
     */
    activeCount: number;

    /**
     * First names of volunteers currently on shift, ordered alphabetically.
     */
    activeFirstNames: string[];

    /**
     * Team accent colour.
     */
    colour: string;

    /**
     * Whether the signed-in volunteer belongs to this team.
     */
    isUserTeam: boolean;

    /**
     * Display name of the team.
     */
    name: string;

    /**
     * URL slug identifying the team in `/volunteers/teams/[team]`.
     */
    slug: string;

    /**
     * Total number of volunteers assigned to this team.
     */
    totalCount: number;
}

/**
 * Full team detail including its roster of volunteers.
 */
interface VolunteerTeamDetail extends VolunteerTeamSummary {
    volunteers: VolunteerSummary[];
}

/**
 * Viewer and event context required to evaluate team and volunteer visibility.
 */
export interface VolunteerViewerContext {
    access: AccessControl;
    currentTime: Temporal.ZonedDateTime;
    event: CachedEvent;
    eventState?: EventState;
    user: { id: number };
    volunteers?: VolunteerAccess;
}

/**
 * Formats an unavailability return timestamp relative to `currentTime` in `timeZone`.
 */
function formatUnavailableUntil(
    availableAgainAtMs: number | undefined,
    localCurrentDate: Temporal.PlainDate,
    timeZone: string): string
{
    if (availableAgainAtMs === undefined)
        return 'indefinite';

    const { sameLogicalDay, time: returnTime } = resolveTimeWithLogicalDay(
        availableAgainAtMs, localCurrentDate, timeZone);

    return formatDate(returnTime, sameLogicalDay ? 'HH:mm' : 'ddd HH:mm');
}

/**
 * Projects a volunteer's live state into a `VolunteerSummary` row for `team`, respecting
 * `volunteerAccess.canSeeShift()` for multi-team shift isolation.
 */
function buildVolunteerSummary(
    eventState: EventState,
    volunteerAccess: VolunteerAccess,
    team: EventTeam,
    volunteerState: VolunteerStateAtTime,
    localCurrentDate: Temporal.PlainDate): VolunteerSummary
{
    const { volunteer } = volunteerState;
    const role = eventState.volunteers.getVolunteerRole(volunteer.id, team.id);

    const visibleActiveAssignments = volunteerState.activeAssignments.filter(
        assignment => volunteerAccess.canSeeShift(assignment.id));

    let activeShift: string | undefined;
    let isBackup: boolean | undefined;

    if (visibleActiveAssignments.length > 0) {
        const primaryShift = eventState.shifts.getShift(visibleActiveAssignments[0].shiftId);
        activeShift = primaryShift?.name;
        if (visibleActiveAssignments.some(
            assignment => eventState.shifts.getShift(assignment.shiftId)?.isBackup))
        {
            isBackup = true;
        }
    }

    let unavailableUntil: string | undefined;
    if (!activeShift && volunteerState.status === 'unavailable') {
        unavailableUntil = formatUnavailableUntil(
            volunteerState.availableAgainAtMs, localCurrentDate, eventState.timeZone);
    }

    return {
        activeShift,
        avatar: volunteer.avatar,
        id: volunteer.id,
        isBackup,
        name: volunteer.name,
        role: role?.name ?? team.title,
        roleLeader: role?.isLeader ? true : undefined,
        unavailableUntil,
    };
}

/**
 * Finalizes a `VolunteerTeamSummary` from sorted `activeFirstNames` and total volunteer count.
 */
function finalizeTeamSummary(
    volunteerAccess: VolunteerAccess,
    team: EventTeam,
    activeFirstNames: string[],
    totalCount: number): VolunteerTeamSummary
{
    activeFirstNames.sort((lhs, rhs) => lhs.localeCompare(rhs));

    return {
        activeCount: activeFirstNames.length,
        activeFirstNames,
        colour: team.colourLight,
        isUserTeam: volunteerAccess.isMemberTeam(team.id),
        name: team.name,
        slug: team.slug,
        totalCount,
    };
}

/**
 * Builds a `VolunteerTeamSummary` for `team` from `stateAtTime` without allocating full roster rows.
 */
function buildTeamSummary(
    stateAtTime: EventStateAtTime,
    volunteerAccess: VolunteerAccess,
    team: EventTeam): VolunteerTeamSummary
{
    const states = stateAtTime.volunteers({ teamId: team.id });
    const activeFirstNames: string[] = [];

    for (const volunteerState of states) {
        const hasVisibleActiveShift = volunteerState.activeAssignments.some(
            assignment => volunteerAccess.canSeeShift(assignment.id));
        if (hasVisibleActiveShift)
            activeFirstNames.push(volunteerState.volunteer.firstName);
    }

    return finalizeTeamSummary(volunteerAccess, team, activeFirstNames, states.length);
}

/**
 * Builds a `VolunteerTeamDetail` for `team` at `currentTime` in a single pass, relying on
 * `VolunteerIndex`'s alphabetical volunteer ordering.
 */
function buildTeamDetail(
    eventState: EventState,
    volunteerAccess: VolunteerAccess,
    team: EventTeam,
    currentTime: Temporal.ZonedDateTime): VolunteerTeamDetail
{
    const states = eventState.at(currentTime).volunteers({ teamId: team.id });
    const localCurrentDate =
        getLogicalDate(toEventTime(currentTime.epochMilliseconds, eventState.timeZone));
    const activeFirstNames: string[] = [];
    const volunteers: VolunteerSummary[] = [];

    for (const volunteerState of states) {
        const summary = buildVolunteerSummary(
            eventState, volunteerAccess, team, volunteerState, localCurrentDate);
        volunteers.push(summary);

        if (summary.activeShift !== undefined)
            activeFirstNames.push(volunteerState.volunteer.firstName);
    }

    return {
        ...finalizeTeamSummary(volunteerAccess, team, activeFirstNames, states.length),
        volunteers,
    };
}

/**
 * Request-cached hub loader deduplicating `getVolunteerTeams()` across navigation and page content.
 */
const resolveVolunteerTeams = cache(
    async (
        event: CachedEvent,
        viewerUserId: number,
        access: AccessControl,
        currentTime: Temporal.ZonedDateTime,
        providedEventState?: EventState,
        providedVolunteers?: VolunteerAccess): Promise<VolunteerTeamSummary[]> =>
    {
        const eventState = providedEventState ?? await getEventState(event);
        if (!eventState)
            return [];

        const volunteerAccess = providedVolunteers ??
            new VolunteerAccess(eventState, viewerUserId, access, event.slug);
        const stateAtTime = eventState.at(currentTime);
        const summaries: VolunteerTeamSummary[] = [];

        for (const team of eventState.volunteers.getTeams()) {
            if (!volunteerAccess.canSeeTeam(team.id))
                continue;

            const summary = buildTeamSummary(stateAtTime, volunteerAccess, team);
            if (summary.totalCount > 0)
                summaries.push(summary);
        }

        return summaries;
    });

/**
 * Request-cached team detail loader deduplicating `getVolunteerTeamDetail()` across `<Header>`
 * async slots and roster body within a single render.
 */
const resolveVolunteerTeamDetail = cache(
    async (
        event: CachedEvent,
        viewerUserId: number,
        access: AccessControl,
        currentTime: Temporal.ZonedDateTime,
        teamSlug: string,
        providedEventState?: EventState,
        providedVolunteers?: VolunteerAccess): Promise<VolunteerTeamDetail | undefined> =>
    {
        const eventState = providedEventState ?? await getEventState(event);
        if (!eventState)
            return undefined;

        const volunteerAccess = providedVolunteers ??
            new VolunteerAccess(eventState, viewerUserId, access, event.slug);
        const team = eventState.volunteers.getTeam(teamSlug);
        if (!team || !volunteerAccess.canSeeTeam(team.id))
            return undefined;

        return buildTeamDetail(eventState, volunteerAccess, team, currentTime);
    });

/**
 * Returns visible volunteer team summaries for the signed-in viewer, ordered alphabetically by
 * team name. Excludes teams with no accepted volunteers.
 */
export async function getVolunteerTeams(
    context: VolunteerViewerContext): Promise<VolunteerTeamSummary[]>
{
    return await resolveVolunteerTeams(
        context.event, context.user.id, context.access, context.currentTime,
        context.eventState, context.volunteers);
}

/**
 * Returns volunteer team detail and live roster for `teamSlug` if the team exists and is visible
 * to the signed-in viewer, or `undefined` otherwise.
 */
export async function getVolunteerTeamDetail(
    context: VolunteerViewerContext,
    teamSlug: string): Promise<VolunteerTeamDetail | undefined>
{
    return await resolveVolunteerTeamDetail(
        context.event, context.user.id, context.access, context.currentTime, teamSlug,
        context.eventState, context.volunteers);
}
