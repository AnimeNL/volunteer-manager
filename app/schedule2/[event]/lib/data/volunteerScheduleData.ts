// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { AccessControl } from '@lib/auth/access';
import type { CachedEvent } from '@lib/cache';
import type { EventShift, EventShiftAssignment, EventState, EventVolunteer } from '@lib/event';
import type { ScheduleProgram } from './scheduleProgram';
import type { VolunteerAccess, VolunteerAccessResult } from '../access';
import type { VolunteerViewerContext } from './volunteerTeamData';
import { formatDate } from '@lib/Temporal';
import { formatTimeRange, getLogicalDate, getTimeslotTiming, groupEntriesByDay,
    resolveTimeWithLogicalDay, toEventTime } from '../programTime';
import { getEventState } from '@lib/event';
import { getFavouritedActivityIds } from './programData';
import { getScheduleProgram } from './scheduleProgram';
import { getVolunteerAccess } from '../access';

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
    showPastDivider: boolean;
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
 * Resolves the team ID representing `volunteer` on a shift owned by `shiftTeamId`. Prefers
 * `shiftTeamId` when the volunteer belongs to it (and it is visible when the viewer has full
 * access), otherwise falling back to their first visible participation (for full-access multi-team
 * volunteers, avoiding hidden-team leaks) or their first participation (for shared-shift
 * cross-team colleagues).
 */
function resolveVolunteerTeamId(
    volunteer: EventVolunteer,
    volunteerAccess: VolunteerAccess,
    shiftTeamId: number): number
{
    const accessResult = volunteerAccess.queryVolunteer(volunteer.id);
    if (accessResult?.level === 'full') {
        if (accessResult.visibleTeamIds.has(shiftTeamId) &&
            volunteer.participations.some(participation => participation.teamId === shiftTeamId))
        {
            return shiftTeamId;
        }

        const visibleParticipation = volunteer.participations.find(
            participation => accessResult.visibleTeamIds.has(participation.teamId));
        return visibleParticipation?.teamId ?? shiftTeamId;
    }

    if (volunteer.participations.some(participation => participation.teamId === shiftTeamId))
        return shiftTeamId;

    return volunteer.participations[0]?.teamId ?? shiftTeamId;
}

/**
 * Builds a `VolunteerShiftPerson` projection for `otherAssignment` relative to `subjectTeamId`.
 */
function buildShiftPerson(
    eventState: EventState,
    volunteerAccess: VolunteerAccess,
    otherAssignment: EventShiftAssignment,
    subjectAssignment: EventShiftAssignment,
    timing: 'from' | 'until'): VolunteerShiftPerson | undefined
{
    const volunteer = eventState.volunteers.getVolunteer(otherAssignment.userId);
    if (!volunteer)
        return undefined;

    const teamId = resolveVolunteerTeamId(volunteer, volunteerAccess, otherAssignment.teamId);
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
        const person = buildShiftPerson(eventState, volunteerAccess, other, assignment, 'from');
        if (person)
            colleagues.push(person);
    }

    const after: VolunteerShiftPerson[] = [];
    for (const other of afterByUser.values()) {
        const person = buildShiftPerson(eventState, volunteerAccess, other, assignment, 'until');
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
            ? accessResult.sharedTeamIds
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
