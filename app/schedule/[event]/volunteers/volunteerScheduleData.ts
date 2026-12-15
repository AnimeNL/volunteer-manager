// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { EventShift, EventShiftAssignment, EventState, EventVolunteer, ScheduleProgram }
    from '@lib/event';
import type { VolunteerAccessResult } from '../lib/access';
import type { VolunteerViewerContext } from './volunteerTeamData';
import { VolunteerAccess } from '../lib/access';
import { formatDate } from '@lib/Temporal';
import { formatShiftLocationLabel, formatTimeRange, getTimeslotTiming, groupEntriesByDay,
    toEventTime } from '../lib/programTime';
import { getEventState } from '@lib/event';
import { getFavouritedActivityIds } from '../lib/favourites';
import { readSettings } from '@lib/Settings';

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
 * Two-step offer state for a volunteer's future assigned shift.
 */
export type ShiftOfferStatus = 'pending' | 'approved';

/**
 * Expandable operational details for a scheduled shift on a volunteer's schedule.
 */
export interface VolunteerShiftDetails {
    after: VolunteerShiftPerson[];
    colleagues: VolunteerShiftPerson[];
    hideNoRelief?: boolean;
    location?: {
        id?: number;
        label: string;
    };
}

/**
 * Single shift or favourited program entry displayed on a volunteer's schedule.
 */
export type VolunteerScheduleEntry =
    | {
        activityId?: number;
        assignmentId: number;
        canOffer?: boolean;
        endMs: number;
        fullTime?: string;
        isPast: boolean;
        offerStatus?: ShiftOfferStatus;
        progress: number | undefined;
        requiresOfferApproval?: boolean;
        shiftDetails: VolunteerShiftDetails;
        startMs: number;
        state: 'active' | 'default' | 'past';
        time: string;
        title: string;
        type: 'shift';
    }
    | {
        activityId: number;
        endMs: number;
        isPast: boolean;
        progress: number | undefined;
        startMs: number;
        state: 'active' | 'default' | 'past';
        time: string;
        timeslotId: number;
        title: string;
        type: 'favourite';
    };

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
    if (volunteerAccess.canSeeTeam(shiftTeamId) &&
        volunteer.participations.some(participation => participation.teamId === shiftTeamId))
    {
        return shiftTeamId;
    }

    const visibleParticipation = volunteer.participations.find(
        participation => volunteerAccess.canSeeTeam(participation.teamId));
    if (visibleParticipation)
        return visibleParticipation.teamId;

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
    const { after, colleagues } = eventState.shifts.getColleaguesAndRelief(
        assignment, other => volunteerAccess.canSeeShift(other.id));

    const buildSortedPeople = (
        entries: readonly EventShiftAssignment[],
        mode: 'from' | 'until'): VolunteerShiftPerson[] =>
    {
        const people: VolunteerShiftPerson[] = [];
        for (const other of entries) {
            const person = buildShiftPerson(eventState, volunteerAccess, other, assignment, mode);
            if (person)
                people.push(person);
        }
        return people.sort((lhs, rhs) =>
            Number(lhs.isCrossTeam) - Number(rhs.isCrossTeam) ||
            lhs.name.localeCompare(rhs.name));
    };

    return {
        after: buildSortedPeople(after, 'until'),
        colleagues: buildSortedPeople(colleagues, 'from'),
    };
}

function resolveShiftOfferStatus(
    assignment: EventShiftAssignment,
    isFutureShift: boolean,
    showOfferStatus: boolean): ShiftOfferStatus | undefined
{
    if (!showOfferStatus || !isFutureShift)
        return undefined;

    if (assignment.available)
        return 'approved';
    if (assignment.offerRequestedMs !== undefined)
        return 'pending';

    return undefined;
}

/**
 * Returns whether the same volunteer continues immediately past `assignment.endMs` on the same
 * shift or same linked program activity.
 */
function hasSelfContinuation(
    assignment: EventShiftAssignment,
    ownAssignments: readonly EventShiftAssignment[]): boolean
{
    return ownAssignments.some(other =>
        other.id !== assignment.id &&
        other.startMs <= assignment.endMs &&
        other.endMs > assignment.endMs &&
        (other.shiftId === assignment.shiftId ||
            (assignment.activityId !== undefined &&
                other.activityId === assignment.activityId)));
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
    nowMs: number,
    options: { cutoffMinutes: number; isSelf: boolean; offersEnabled: boolean }): VolunteerScheduleEntry[]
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

        const isFutureShift = state === 'default' && !isPast;
        const canOffer = options.isSelf && options.offersEnabled && isFutureShift;
        const team = eventState.volunteers.getTeam(assignment.teamId);
        const cutoffMs = options.cutoffMinutes > 0 ? options.cutoffMinutes * 60 * 1000 : 0;
        const requiresOfferApproval = canOffer
            ? Boolean(team?.shiftOfferApproval) ||
                (cutoffMs > 0 && assignment.startMs - nowMs <= cutoffMs)
            : undefined;
        const offerStatus = resolveShiftOfferStatus(
            assignment, isFutureShift, options.isSelf);
        const hideNoRelief =
            shift.isBackup || hasSelfContinuation(assignment, assignments) ? true : undefined;

        entries.push({
            activityId: linkableActivityId,
            assignmentId: assignment.id,
            canOffer,
            endMs: assignment.endMs,
            fullTime: formatTimeRange(start, end, { includeDay: true }),
            isPast,
            offerStatus,
            progress,
            requiresOfferApproval,
            shiftDetails: {
                after,
                colleagues,
                hideNoRelief,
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
                isPast,
                progress,
                startMs: slot.startMs,
                state,
                time: formatTimeRange(start, end),
                timeslotId: slot.id,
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
 * Returns a volunteer's base profile and day-grouped schedule (shifts plus favourited events when
 * viewing oneself), enforcing `VolunteerAccess` visibility tiers.
 */
export async function getVolunteerSchedule(
    context: VolunteerViewerContext,
    targetUserId: number): Promise<VolunteerScheduleData | undefined>
{
    const { access, currentTime, event, user } = context;
    const isSelf = targetUserId === user.id;

    const [ eventState, favouritedActivityIds, offerSettings ] = await Promise.all([
        context.eventState ? Promise.resolve(context.eventState) : getEventState(event),
        isSelf ? getFavouritedActivityIds(event.id, targetUserId) : Promise.resolve(undefined),
        isSelf
            ? readSettings([
                'schedule-enable-shift-offers',
                'schedule-shift-offer-approval-cutoff-minutes',
            ])
            : Promise.resolve(undefined),
    ]);

    if (!eventState)
        return undefined;

    const volunteerAccess = context.volunteers ??
        new VolunteerAccess(eventState, user.id, access, event.slug);

    const nowMs = currentTime.epochMilliseconds;
    const scheduleProgram = eventState.scheduleProgram;
    const accessResult = volunteerAccess.queryVolunteer(targetUserId);
    const volunteer = eventState.volunteers.getVolunteer(targetUserId);
    const favouriteEntries = isSelf && favouritedActivityIds
        ? collectFavouriteEntries(eventState, scheduleProgram, favouritedActivityIds, nowMs)
        : [];

    if (!accessResult || !volunteer) {
        if (!isSelf)
            return undefined;

        return {
            accessLevel: 'full',
            canEditAvatar: false,
            days: groupEntriesByDay(favouriteEntries, eventState.timeZone),
            hasFavourites: favouriteEntries.length > 0,
            hasShifts: false,
            isSelf: true,
            name: 'Your schedule',
            subtitle: event.shortName,
            notes: [],
        };
    }

    const shiftEntries = collectVisibleShiftEntries(
        eventState, scheduleProgram, volunteerAccess, targetUserId, nowMs, {
            cutoffMinutes: offerSettings?.['schedule-shift-offer-approval-cutoff-minutes'] ?? 30,
            isSelf,
            offersEnabled: !!offerSettings?.['schedule-enable-shift-offers'],
        });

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
}
