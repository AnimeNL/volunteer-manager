// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { AccessControl } from '@lib/auth/access';
import type { CachedEvent } from '@lib/cache';
import type { EventShift, EventShiftAssignment, EventState, EventStateAtTime, EventTeam,
    EventVolunteer, VolunteerStateAtTime } from '@lib/event';
import type { ScheduleProgram } from './scheduleProgram';
import type { VolunteerAccess, VolunteerAccessContext, VolunteerAccessResult } from '../access';
import { formatTimeRange, getLogicalDate, getTimeslotTiming, groupEntriesByDay,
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
interface VolunteerScheduleDay {
    dateKey: string;
    entries: VolunteerScheduleEntry[];
    isPast: boolean;
    label: string;
}

/**
 * Team-scoped participation notes visible or editable for a volunteer on their schedule page.
 */
export interface VolunteerTeamNote {
    canEdit: boolean;
    notes?: string;
    teamColour: string;
    teamId: number;
    teamName: string;
    teamSlug: string;
}

/**
 * Base profile and day-grouped schedule for an individual volunteer.
 */
export interface VolunteerScheduleData {
    accessLevel: 'full' | 'shared-shift';
    avatar?: string;
    canEditAvatar: boolean;
    days: VolunteerScheduleDay[];
    hasFavourites: boolean;
    hasShifts: boolean;
    id?: number;
    isSelf: boolean;
    name: string;
    notes: VolunteerTeamNote[];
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
 * Converts `epochMs` to `timeZone` and returns both the zoned time and whether it falls on the same
 * logical festival day as `referenceTime`.
 */
function resolveTimeWithLogicalDay(
    epochMs: number,
    referenceLogicalDate: Temporal.PlainDate,
    timeZone: string): { sameLogicalDay: boolean; time: Temporal.ZonedDateTime }
{
    const time = toEventTime(epochMs, timeZone);
    return {
        sameLogicalDay: getLogicalDate(time).equals(referenceLogicalDate),
        time,
    };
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

    const localCurrentDate = getLogicalDate(toEventTime(currentTime.epochMilliseconds, timeZone));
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
    const activeFirstNames: string[] = [];
    const volunteers: VolunteerSummary[] = [];

    for (const volunteerState of states) {
        const summary =
            buildVolunteerSummary(eventState, volunteerAccess, team, volunteerState, currentTime);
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
        currentTime: Temporal.ZonedDateTime): Promise<VolunteerTeamSummary[]> =>
    {
        const [ eventState, volunteerAccess ] = await Promise.all([
            getEventState(event),
            getVolunteerAccess({ access, event, user: { id: viewerUserId } }),
        ]);
        if (!eventState)
            return [];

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

    if (!entries.length) {
        if (accessResult.level === 'shared-shift' && sharedTeamIds?.size) {
            return [ ...sharedTeamIds ]
                .map(teamId => eventState.volunteers.getTeam(teamId)?.name)
                .filter((name): name is string => !!name)
                .join(', ');
        }

        return '';
    }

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
 * Resolves the team ID representing `volunteer` on a shift owned by `shiftTeamId`. Prefers the
 * volunteer's own team assignment, using `shiftTeamId` when they belong to it (including when they
 * participate in multiple teams) and otherwise falling back to their first participation.
 */
function resolveVolunteerTeamId(volunteer: EventVolunteer, shiftTeamId: number): number {
    if (volunteer.participations.some(participation => participation.teamId === shiftTeamId))
        return shiftTeamId;

    return volunteer.participations[0]?.teamId ?? shiftTeamId;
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

    const teamId = resolveVolunteerTeamId(volunteer, otherAssignment.teamId);
    const team = eventState.volunteers.getTeam(teamId);
    return {
        from: timing === 'from' && otherAssignment.startMs > subjectAssignment.startMs
            ? formatDate(toEventTime(otherAssignment.startMs, eventState.timeZone), 'HH:mm')
            : undefined,
        id: volunteer.id,
        isCrossTeam: teamId !== subjectAssignment.teamId,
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
    const queryEndMs = assignment.endMs + 1;
    const candidates = new Map<number, EventShiftAssignment>();
    for (const candidate of eventState.shifts.getOverlappingAssignments(
        assignment.startMs, queryEndMs, { shiftId: assignment.shiftId }))
    {
        candidates.set(candidate.id, candidate);
    }

    if (assignment.activityId !== undefined) {
        for (const candidate of eventState.shifts.getOverlappingAssignments(
            assignment.startMs, queryEndMs, { activityId: assignment.activityId }))
        {
            candidates.set(candidate.id, candidate);
        }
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
    const locationCache = new Map<number, VolunteerShiftDetails['location']>();

    for (const assignment of assignments) {
        if (!volunteerAccess.canSeeShift(assignment.id))
            continue;

        const shift = eventState.shifts.getShift(assignment.shiftId);
        if (!shift)
            continue;

        const linkableActivityId = scheduleProgram.getActivityIdForShift(shift.id);

        let location: VolunteerShiftDetails['location'];
        if (shift.locationId !== undefined) {
            if (!locationCache.has(shift.locationId)) {
                locationCache.set(
                    shift.locationId, resolveShiftLocation(eventState, scheduleProgram, shift));
            }
            location = locationCache.get(shift.locationId);
        }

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
                location,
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
 * Collects team-scoped volunteer notes that the viewer is permitted to read or edit, ordered
 * alphabetically by team name.
 */
function collectVisibleVolunteerNotes(
    eventState: EventState,
    volunteer: EventVolunteer,
    accessResult: VolunteerAccessResult): VolunteerTeamNote[]
{
    if (accessResult.level !== 'full')
        return [];

    const notes: VolunteerTeamNote[] = [];
    for (const participation of volunteer.participations) {
        const canRead = accessResult.readableNoteTeamIds.has(participation.teamId);
        const canEdit = accessResult.editableNoteTeamIds.has(participation.teamId);
        if (!canRead && !canEdit)
            continue;

        const team = eventState.volunteers.getTeam(participation.teamId);
        if (!team)
            continue;

        const trimmedNotes = canRead ? participation.notes?.trim() : undefined;
        notes.push({
            canEdit,
            notes: trimmedNotes || undefined,
            teamColour: team.colourLight,
            teamId: team.id,
            teamName: team.name,
            teamSlug: team.slug,
        });
    }

    notes.sort((lhs, rhs) => lhs.teamName.localeCompare(rhs.teamName));
    return notes;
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
                canEditAvatar: false,
                days: groupEntriesByDay(favouriteEntries, eventState.timeZone),
                hasFavourites: favouriteEntries.length > 0,
                hasShifts: false,
                isSelf: true,
                name: 'Your schedule',
                notes: [],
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
            canEditAvatar: accessResult.canEditAvatar,
            days: groupEntriesByDay([ ...shiftEntries, ...favouriteEntries ], eventState.timeZone),
            hasFavourites: favouriteEntries.length > 0,
            hasShifts: shiftEntries.length > 0,
            id: volunteer.id,
            isSelf,
            name: volunteer.name,
            notes: collectVisibleVolunteerNotes(eventState, volunteer, accessResult),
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
        currentTime: Temporal.ZonedDateTime): Promise<OverviewShifts | undefined> =>
    {
        const eventState = await getEventState(event);
        if (!eventState)
            return undefined;

        const nowMs = currentTime.epochMilliseconds;
        const nowLogicalDate = getLogicalDate(toEventTime(nowMs, eventState.timeZone));

        let active: OverviewActiveShift | undefined;
        let upcoming: OverviewUpcomingShift | undefined;

        for (const assignment of eventState.shifts.getAssignmentsForVolunteer(viewerUserId)) {
            if (assignment.endMs <= nowMs)
                continue;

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
                const { sameLogicalDay, time: start } = resolveTimeWithLogicalDay(
                    assignment.startMs, nowLogicalDate, eventState.timeZone);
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
    return await resolveOverviewShifts(context.event, context.user.id, context.currentTime);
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
