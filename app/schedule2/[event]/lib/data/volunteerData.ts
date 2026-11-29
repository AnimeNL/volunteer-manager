// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { AccessControl } from '@lib/auth/access';
import type { CachedEvent } from '@lib/cache';
import type { EventShift, EventShiftAssignment, EventState, EventTeam, EventVolunteer,
    VolunteerStateAtTime } from '@lib/event';
import type { ScheduleProgram } from './scheduleProgram';
import type { VolunteerAccess, VolunteerAccessContext, VolunteerAccessResult } from '../access';
import { compareTimeslots, formatTimeRange, getLogicalDate, getTimeslotTiming,
    toEventTime } from '../programTime';
import { formatDate } from '@lib/Temporal';
import { getEventState } from '@lib/event';
import { getFavouritedActivityIds } from './programData';
import { getScheduleProgram } from './scheduleProgram';
import { getVolunteerAccess } from '../access';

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
 * Colleague working alongside or continuing after a volunteer on a shift.
 */
export interface VolunteerShiftPerson {
    from?: string;
    id: number;
    isCrossTeam: boolean;
    name: string;
    teamColour?: string;
    teamName?: string;
    until?: string;
}

/**
 * Expandable operational details for a scheduled shift on a volunteer's schedule.
 */
export interface VolunteerShiftDetails {
    after: VolunteerShiftPerson[];
    colleagues: VolunteerShiftPerson[];
    location?: {
        id?: number;
        label: string;
    };
}

/**
 * Single shift or favourited program entry displayed on a volunteer's schedule.
 */
export interface VolunteerScheduleEntry {
    activityId?: number;
    endMs: number;
    id: string;
    isPast: boolean;
    progress: number | undefined;
    shiftDetails?: VolunteerShiftDetails;
    startMs: number;
    state: 'active' | 'default' | 'past';
    time: string;
    title: string;
    type: 'favourite' | 'shift';
}

/**
 * Logical festival day grouping shifts and favourited events on a volunteer's schedule.
 */
export interface VolunteerScheduleDay {
    dateKey: string;
    entries: VolunteerScheduleEntry[];
    isPast: boolean;
    label: string;
}

/**
 * Base profile and day-grouped schedule for an individual volunteer.
 */
export interface VolunteerScheduleData {
    accessLevel: 'full' | 'shared-shift';
    avatar?: string;
    days: VolunteerScheduleDay[];
    hasFavourites: boolean;
    hasShifts: boolean;
    isSelf: boolean;
    name: string;
    phoneNumber?: string;
    subtitle: string;
}

/**
 * Active shift summary rendered in `<OverviewShiftCard>`.
 */
interface OverviewActiveShift {
    id: number;
    location?: string;
    progress: number;
    title: string;
    until: string;
}

/**
 * Next upcoming shift summary rendered in `<OverviewShiftCard>`.
 */
interface OverviewUpcomingShift {
    id: number;
    location?: string;
    startLabel: string;
    title: string;
}

/**
 * Current and next upcoming shift summaries for the signed-in volunteer on the overview page.
 */
export interface OverviewShifts {
    active?: OverviewActiveShift;
    upcoming?: OverviewUpcomingShift;
}

/**
 * Viewer and event context required to evaluate team and volunteer visibility.
 */
interface VolunteerViewerContext extends VolunteerAccessContext {
    currentTime: Temporal.ZonedDateTime;
}

/**
 * Formats an unavailability return timestamp relative to `currentTime` in `timeZone`.
 */
function formatUnavailableUntil(
    availableAgainAtMs: number | undefined,
    currentTime: Temporal.ZonedDateTime,
    timeZone: string): string
{
    if (availableAgainAtMs === undefined)
        return 'indefinite';

    const returnTime = toEventTime(availableAgainAtMs, timeZone);

    const sameDay = returnTime.year === currentTime.year &&
        returnTime.month === currentTime.month &&
        returnTime.day === currentTime.day;

    return formatDate(returnTime, sameDay ? 'HH:mm' : 'ddd HH:mm');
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
    currentTime: Temporal.ZonedDateTime): VolunteerSummary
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
            volunteerState.availableAgainAtMs, currentTime, eventState.timeZone);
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
 * Builds a `VolunteerTeamSummary` for `team` at `currentTime` without allocating full roster rows.
 */
function buildTeamSummary(
    eventState: EventState,
    volunteerAccess: VolunteerAccess,
    team: EventTeam,
    currentTime: Temporal.ZonedDateTime): VolunteerTeamSummary
{
    const states = eventState.at(currentTime).volunteers({ teamId: team.id });
    const activeFirstNames: string[] = [];

    for (const volunteerState of states) {
        const hasVisibleActiveShift = volunteerState.activeAssignments.some(
            assignment => volunteerAccess.canSeeShift(assignment.id));
        if (hasVisibleActiveShift)
            activeFirstNames.push(volunteerState.volunteer.firstName);
    }

    activeFirstNames.sort((lhs, rhs) => lhs.localeCompare(rhs));

    return {
        activeCount: activeFirstNames.length,
        activeFirstNames,
        colour: team.colourLight,
        isUserTeam: volunteerAccess.isMemberTeam(team.id),
        name: team.name,
        slug: team.slug,
        totalCount: states.length,
    };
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
    const activeFirstNames: string[] = [];
    const volunteers: VolunteerSummary[] = [];

    for (const volunteerState of states) {
        const summary =
            buildVolunteerSummary(eventState, volunteerAccess, team, volunteerState, currentTime);
        volunteers.push(summary);

        if (summary.activeShift !== undefined)
            activeFirstNames.push(volunteerState.volunteer.firstName);
    }

    activeFirstNames.sort((lhs, rhs) => lhs.localeCompare(rhs));

    return {
        activeCount: activeFirstNames.length,
        activeFirstNames,
        colour: team.colourLight,
        isUserTeam: volunteerAccess.isMemberTeam(team.id),
        name: team.name,
        slug: team.slug,
        totalCount: states.length,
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
        currentTime: Temporal.ZonedDateTime): Promise<VolunteerTeamSummary[]> =>
    {
        const [ eventState, volunteerAccess ] = await Promise.all([
            getEventState(event),
            getVolunteerAccess({ access, event, user: { id: viewerUserId } }),
        ]);
        if (!eventState)
            return [];

        const summaries: VolunteerTeamSummary[] = [];

        for (const team of eventState.volunteers.getTeams()) {
            if (!volunteerAccess.canSeeTeam(team.id))
                continue;

            const summary = buildTeamSummary(eventState, volunteerAccess, team, currentTime);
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
        teamSlug: string): Promise<VolunteerTeamDetail | undefined> =>
    {
        const [ eventState, volunteerAccess ] = await Promise.all([
            getEventState(event),
            getVolunteerAccess({ access, event, user: { id: viewerUserId } }),
        ]);
        if (!eventState)
            return undefined;

        const team = eventState.volunteers.getTeam(teamSlug);
        if (!team || !volunteerAccess.canSeeTeam(team.id))
            return undefined;

        return buildTeamDetail(eventState, volunteerAccess, team, currentTime);
    });

/**
 * Formats the volunteer's role and team subtitle based on their visible participations.
 */
function formatVolunteerSubtitle(
    eventState: EventState,
    volunteer: EventVolunteer,
    accessResult: VolunteerAccessResult,
    sharedTeamIds?: ReadonlySet<number>): string
{
    const visibleTeamIds = accessResult.level === 'full'
        ? accessResult.visibleTeamIds
        : sharedTeamIds;
    const visibleParticipations = visibleTeamIds
        ? volunteer.participations.filter(p => visibleTeamIds.has(p.teamId))
        : [];

    const entries: { role: string; team: string }[] = [];
    for (const participation of visibleParticipations) {
        const team = eventState.volunteers.getTeam(participation.teamId);
        if (!team)
            continue;

        const role = eventState.volunteers.getRole(participation.roleId)?.name ?? team.title;
        entries.push({ role, team: team.name });
    }

    if (!entries.length)
        return '';

    if (entries.length === 1) {
        const { role, team } = entries[0];
        return role === team ? role : `${role} · ${team}`;
    }

    const uniqueRoles = new Set(entries.map(entry => entry.role));
    const teamNames = entries.map(entry => entry.team).join(', ');
    if (uniqueRoles.size === 1)
        return `${entries[0].role} · ${teamNames}`;

    return teamNames;
}

/**
 * Formats a human-readable location label for `shift`, combining area and location names when they
 * differ.
 */
function formatShiftLocationLabel(
    eventState: EventState,
    shift: EventShift): string | undefined
{
    if (shift.locationId === undefined)
        return undefined;

    const location = eventState.program.getLocation(shift.locationId);
    if (!location)
        return undefined;

    const area = eventState.program.getArea(location.areaId);
    return area && area.name !== location.name
        ? `${area.name} · ${location.name}`
        : location.name;
}

/**
 * Resolves a human-readable location label and optional public location link for `shift`.
 */
function resolveShiftLocation(
    eventState: EventState,
    scheduleProgram: ScheduleProgram,
    shift: EventShift): VolunteerShiftDetails['location']
{
    const label = formatShiftLocationLabel(eventState, shift);
    if (!label || shift.locationId === undefined)
        return undefined;

    const hasProgramTimeslots =
        scheduleProgram.getTimeslotsForLocation(shift.locationId).length > 0;

    return {
        id: hasProgramTimeslots ? shift.locationId : undefined,
        label,
    };
}

/**
 * Builds a `VolunteerShiftPerson` projection for `otherAssignment` relative to `subjectTeamId`.
 */
function buildShiftPerson(
    eventState: EventState,
    otherAssignment: EventShiftAssignment,
    subjectAssignment: EventShiftAssignment,
    timing: 'from' | 'until'): VolunteerShiftPerson | undefined
{
    const volunteer = eventState.volunteers.getVolunteer(otherAssignment.userId);
    if (!volunteer)
        return undefined;

    const team = eventState.volunteers.getTeam(otherAssignment.teamId);
    return {
        from: timing === 'from' && otherAssignment.startMs > subjectAssignment.startMs
            ? formatDate(toEventTime(otherAssignment.startMs, eventState.timeZone), 'HH:mm')
            : undefined,
        id: volunteer.id,
        isCrossTeam: otherAssignment.teamId !== subjectAssignment.teamId,
        name: volunteer.name,
        teamColour: team?.colourLight,
        teamName: team?.name,
        until: timing === 'until'
            ? formatDate(toEventTime(otherAssignment.endMs, eventState.timeZone), 'HH:mm')
            : undefined,
    };
}

/**
 * Collects visible colleagues overlapping `assignment` and volunteers remaining on shift after
 * `assignment.endMs` (`startMs <= endMs && endMs > assignment.endMs`), across teams when linked
 * to the same program activity.
 */
function collectShiftColleaguesAndRelief(
    eventState: EventState,
    volunteerAccess: VolunteerAccess,
    assignment: EventShiftAssignment): {
    after: VolunteerShiftPerson[];
    colleagues: VolunteerShiftPerson[];
} {
    const candidates = new Map<number, EventShiftAssignment>();
    for (const candidate of eventState.shifts.getAssignmentsForShift(assignment.shiftId))
        candidates.set(candidate.id, candidate);

    if (assignment.activityId !== undefined) {
        for (const candidate of eventState.shifts.getAssignmentsForActivity(assignment.activityId))
            candidates.set(candidate.id, candidate);
    }

    const colleagueByUser = new Map<number, EventShiftAssignment>();
    const afterByUser = new Map<number, EventShiftAssignment>();

    for (const other of candidates.values()) {
        if (other.userId === assignment.userId || !volunteerAccess.canSeeShift(other.id))
            continue;

        if (other.startMs < assignment.endMs && assignment.startMs < other.endMs) {
            const existing = colleagueByUser.get(other.userId);
            if (!existing || other.startMs < existing.startMs)
                colleagueByUser.set(other.userId, other);
        }

        if (other.startMs <= assignment.endMs && other.endMs > assignment.endMs) {
            const existing = afterByUser.get(other.userId);
            if (!existing || other.endMs > existing.endMs)
                afterByUser.set(other.userId, other);
        }
    }

    const colleagues: VolunteerShiftPerson[] = [];
    for (const other of colleagueByUser.values()) {
        const person = buildShiftPerson(eventState, other, assignment, 'from');
        if (person)
            colleagues.push(person);
    }

    const after: VolunteerShiftPerson[] = [];
    for (const other of afterByUser.values()) {
        const person = buildShiftPerson(eventState, other, assignment, 'until');
        if (person)
            after.push(person);
    }

    const comparePeople = (lhs: VolunteerShiftPerson, rhs: VolunteerShiftPerson) =>
        Number(lhs.isCrossTeam) - Number(rhs.isCrossTeam) ||
        lhs.name.localeCompare(rhs.name);

    colleagues.sort(comparePeople);
    after.sort(comparePeople);

    return { after, colleagues };
}

/**
 * Collects visible shift entries for `targetUserId`, resolving program links for shifts
 * represented on `scheduleProgram`.
 */
function collectVisibleShiftEntries(
    eventState: EventState,
    scheduleProgram: ScheduleProgram,
    volunteerAccess: VolunteerAccess,
    targetUserId: number,
    nowMs: number): VolunteerScheduleEntry[]
{
    const entries: VolunteerScheduleEntry[] = [];
    const assignments = eventState.shifts.getAssignmentsForVolunteer(targetUserId);

    for (const assignment of assignments) {
        if (!volunteerAccess.canSeeShift(assignment.id))
            continue;

        const shift = eventState.shifts.getShift(assignment.shiftId);
        if (!shift)
            continue;

        const linkableActivityId = scheduleProgram.getActivityIdForShift(shift.id);

        const start = toEventTime(assignment.startMs, eventState.timeZone);
        const end = toEventTime(assignment.endMs, eventState.timeZone);
        const { isPast, progress, state } = getTimeslotTiming(
            assignment.startMs, assignment.endMs, nowMs);
        const { after, colleagues } = collectShiftColleaguesAndRelief(
            eventState, volunteerAccess, assignment);

        entries.push({
            activityId: linkableActivityId,
            endMs: assignment.endMs,
            id: `s/${assignment.id}`,
            isPast,
            progress,
            shiftDetails: {
                after,
                colleagues,
                location: resolveShiftLocation(eventState, scheduleProgram, shift),
            },
            startMs: assignment.startMs,
            state,
            time: formatTimeRange(start, end),
            title: shift.name,
            type: 'shift',
        });
    }

    return entries;
}

/**
 * Collects favourited program timeslot entries for `favouritedActivityIds`.
 */
function collectFavouriteEntries(
    eventState: EventState,
    scheduleProgram: ScheduleProgram,
    favouritedActivityIds: ReadonlySet<number>,
    nowMs: number): VolunteerScheduleEntry[]
{
    const entries: VolunteerScheduleEntry[] = [];

    for (const activityId of favouritedActivityIds) {
        const activity = scheduleProgram.getActivity(activityId);
        if (!activity)
            continue;

        for (const slot of scheduleProgram.getTimeslotsForActivity(activityId)) {
            const start = toEventTime(slot.startMs, eventState.timeZone);
            const end = toEventTime(slot.endMs, eventState.timeZone);
            const { isPast, progress, state } = getTimeslotTiming(
                slot.startMs, slot.endMs, nowMs);

            entries.push({
                activityId: activity.id,
                endMs: slot.endMs,
                id: `f/${slot.id}`,
                isPast,
                progress,
                startMs: slot.startMs,
                state,
                time: formatTimeRange(start, end),
                title: activity.title,
                type: 'favourite',
            });
        }
    }

    return entries;
}

/**
 * Groups schedule entries by logical festival day, sorting active/upcoming days before past days.
 */
function groupEntriesByDay(
    entries: readonly VolunteerScheduleEntry[],
    timeZone: string): VolunteerScheduleDay[]
{
    const dayMap = new Map<string, {
        dateKey: string;
        entries: VolunteerScheduleEntry[];
        label: string;
    }>();

    for (const entry of entries) {
        const logicalDate = getLogicalDate(toEventTime(entry.startMs, timeZone));
        const dateKey = logicalDate.toString();

        let day = dayMap.get(dateKey);
        if (!day) {
            day = { dateKey, entries: [], label: formatDate(logicalDate, 'dddd') };
            dayMap.set(dateKey, day);
        }

        day.entries.push(entry);
    }

    return [ ...dayMap.values() ]
        .map(day => {
            day.entries.sort(compareTimeslots);
            return { ...day, isPast: day.entries.every(entry => entry.isPast) };
        })
        .sort((lhs, rhs) =>
            Number(lhs.isPast) - Number(rhs.isPast) ||
            lhs.dateKey.localeCompare(rhs.dateKey));
}

/**
 * Request-cached loader for an individual volunteer's profile and day-grouped schedule.
 */
const resolveVolunteerSchedule = cache(
    async (
        event: CachedEvent,
        viewerUserId: number,
        access: AccessControl,
        currentTime: Temporal.ZonedDateTime,
        targetUserId: number): Promise<VolunteerScheduleData | undefined> =>
    {
        const isSelf = targetUserId === viewerUserId;
        const [ eventState, volunteerAccess, favouritedActivityIds ] = await Promise.all([
            getEventState(event),
            getVolunteerAccess({ access, event, user: { id: viewerUserId } }),
            isSelf ? getFavouritedActivityIds(event.id, targetUserId) : Promise.resolve(undefined),
        ]);

        if (!eventState)
            return undefined;

        const nowMs = currentTime.epochMilliseconds;
        const scheduleProgram = getScheduleProgram(eventState);
        const accessResult = volunteerAccess.queryVolunteer(targetUserId);
        const volunteer = eventState.volunteers.getVolunteer(targetUserId);

        if (!accessResult || !volunteer) {
            if (!isSelf)
                return undefined;

            const favouriteEntries = favouritedActivityIds
                ? collectFavouriteEntries(eventState, scheduleProgram, favouritedActivityIds, nowMs)
                : [];

            return {
                accessLevel: 'full',
                days: groupEntriesByDay(favouriteEntries, eventState.timeZone),
                hasFavourites: favouriteEntries.length > 0,
                hasShifts: false,
                isSelf: true,
                name: 'Your schedule',
                subtitle: event.shortName,
            };
        }

        const shiftEntries = collectVisibleShiftEntries(
            eventState, scheduleProgram, volunteerAccess, targetUserId, nowMs);
        const favouriteEntries = isSelf && favouritedActivityIds
            ? collectFavouriteEntries(eventState, scheduleProgram, favouritedActivityIds, nowMs)
            : [];

        const sharedTeamIds = accessResult.level === 'shared-shift'
            ? new Set(eventState.shifts.getAssignmentsForVolunteer(targetUserId)
                .filter(assignment => volunteerAccess.canSeeShift(assignment.id))
                .map(assignment => assignment.teamId))
            : undefined;

        return {
            accessLevel: accessResult.level,
            avatar: volunteer.avatar,
            days: groupEntriesByDay([ ...shiftEntries, ...favouriteEntries ], eventState.timeZone),
            hasFavourites: favouriteEntries.length > 0,
            hasShifts: shiftEntries.length > 0,
            isSelf,
            name: volunteer.name,
            phoneNumber: accessResult.canViewPhoneNumber ? volunteer.phoneNumber : undefined,
            subtitle: formatVolunteerSubtitle(eventState, volunteer, accessResult, sharedTeamIds),
        };
    });

/**
 * Returns visible volunteer team summaries for the signed-in viewer, ordered alphabetically by
 * team name. Excludes teams with no accepted volunteers.
 */
export async function getVolunteerTeams(
    context: VolunteerViewerContext): Promise<VolunteerTeamSummary[]>
{
    return await resolveVolunteerTeams(
        context.event, context.user.id, context.access, context.currentTime);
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
        context.event, context.user.id, context.access, context.currentTime, teamSlug);
}

/**
 * Request-cached loader resolving the signed-in volunteer's current active shift and next upcoming
 * shift for the overview page.
 */
const resolveOverviewShifts = cache(
    async (
        event: CachedEvent,
        viewerUserId: number,
        access: AccessControl,
        currentTime: Temporal.ZonedDateTime): Promise<OverviewShifts | undefined> =>
    {
        const [ eventState, volunteerAccess ] = await Promise.all([
            getEventState(event),
            getVolunteerAccess({ access, event, user: { id: viewerUserId } }),
        ]);

        if (!eventState)
            return undefined;

        const nowMs = currentTime.epochMilliseconds;
        const nowLogicalDate = getLogicalDate(toEventTime(nowMs, eventState.timeZone));

        const visibleAssignments = eventState.shifts
            .getAssignmentsForVolunteer(viewerUserId)
            .filter(assignment =>
                assignment.endMs > nowMs && volunteerAccess.canSeeShift(assignment.id))
            .sort((lhs, rhs) => lhs.startMs - rhs.startMs || lhs.endMs - rhs.endMs);

        let active: OverviewActiveShift | undefined;
        let upcoming: OverviewUpcomingShift | undefined;

        for (const assignment of visibleAssignments) {
            const shift = eventState.shifts.getShift(assignment.shiftId);
            if (!shift)
                continue;

            if (assignment.startMs <= nowMs) {
                if (!active) {
                    const end = toEventTime(assignment.endMs, eventState.timeZone);
                    const { progress } = getTimeslotTiming(
                        assignment.startMs, assignment.endMs, nowMs);

                    active = {
                        id: assignment.id,
                        location: formatShiftLocationLabel(eventState, shift),
                        progress: progress ?? 0,
                        title: shift.name,
                        until: formatDate(end, 'HH:mm'),
                    };
                }
            } else if (!upcoming) {
                const start = toEventTime(assignment.startMs, eventState.timeZone);
                const sameLogicalDay = getLogicalDate(start).equals(nowLogicalDate);
                const startLabel = sameLogicalDay
                    ? `at ${formatDate(start, 'HH:mm')}`
                    : `${formatDate(start, 'ddd')} at ${formatDate(start, 'HH:mm')}`;

                upcoming = {
                    id: assignment.id,
                    location: formatShiftLocationLabel(eventState, shift),
                    startLabel,
                    title: shift.name,
                };
            }

            if (active && upcoming)
                break;
        }

        if (!active && !upcoming)
            return undefined;

        return { active, upcoming };
    });

/**
 * Returns the signed-in volunteer's current active shift and next upcoming shift for the overview
 * page, or `undefined` when they have no remaining shifts.
 */
export async function getOverviewShifts(
    context: VolunteerViewerContext): Promise<OverviewShifts | undefined>
{
    return await resolveOverviewShifts(
        context.event, context.user.id, context.access, context.currentTime);
}

/**
 * Returns a volunteer's base profile and day-grouped schedule (shifts plus favourited events when
 * viewing oneself), enforcing `VolunteerAccess` visibility tiers.
 */
export async function getVolunteerSchedule(
    context: VolunteerViewerContext,
    targetUserId: number): Promise<VolunteerScheduleData | undefined>
{
    return await resolveVolunteerSchedule(
        context.event, context.user.id, context.access, context.currentTime, targetUserId);
}
