// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { AccessControl } from '@lib/auth/access';
import type { CachedEvent } from '@lib/cache';
import type { EventShift, EventShiftAssignment, EventState, EventTeam,
    EventVolunteer, VolunteerStateAtTime } from '@lib/event';
import type { VolunteerAccessResult } from '../lib/access';
import { VolunteerAccess } from '../lib/access';
import { formatDate } from '@lib/Temporal';
import { formatShiftLocationLabel, formatTimeRange, getLogicalDate, getTimeslotTiming,
    groupEntriesByDay, isAfterMidnight, resolveTimeWithLogicalDay, toEventTime }
    from '../lib/programTime';
import { getEventState } from '@lib/event';
import { getFavouritedActivityIds } from '../lib/favourites';
import { getTeam } from '@lib/cache';
import { type Settings, readSetting, readSettings } from '@lib/Settings';
import db, { tScheduleSwaps } from '@lib/database';

import { kScheduleSwapStatus } from '@lib/database';

const kNameCollator = new Intl.Collator();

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
 * Candidate shift belonging to the signed-in volunteer for swapping with a colleague's shift.
 */
export interface ShiftSwapCandidate {
    assignmentId: number;
    clash: boolean;
    dayLabel: string;
    time: string;
    title: string;
}

/**
 * Eligibility state for swapping with a colleague's shift from their schedule page.
 */
export type ShiftSwapState =
    | { candidates: ShiftSwapCandidate[]; eligible: true }
    | { eligible: false; reason: string };

/**
 * Pending outgoing shift-swap invite initiated by the signed-in volunteer.
 */
export interface PendingShiftSwap {
    swapId: number;
    swapUrl: string;
    targetName: string;
    targetShiftLabel: string;
}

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
        pendingSwap?: PendingShiftSwap;
        progress: number | undefined;
        requiresOfferApproval?: boolean;
        shiftDetails: VolunteerShiftDetails;
        startMs: number;
        state: 'active' | 'default' | 'past';
        swapState?: ShiftSwapState;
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
    firstName?: string;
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
 * Individual volunteer entry displayed in a team roster.
 */
export interface VolunteerSummary {
    activeShift?: string;
    avatar?: string;
    id: number;
    isBackup?: boolean;
    name: string;
    role: string;
    roleLeader?: boolean;
    unavailableUntil?: string;
}

/**
 * Team summary displayed on the `/volunteers` hub page.
 */
export interface VolunteerTeamSummary {
    activeCount: number;
    activeFirstNames: string[];
    colour: string;
    isUserTeam: boolean;
    name: string;
    slug: string;
    totalCount: number;
}

/**
 * Full team detail including its roster of volunteers.
 */
interface VolunteerTeamDetail extends Omit<VolunteerTeamSummary, 'activeFirstNames'> {
    volunteers: VolunteerSummary[];
}

/**
 * Viewer and event context required to evaluate team and volunteer visibility.
 */
interface VolunteerViewerContext {
    access: AccessControl;
    currentTime: Temporal.ZonedDateTime;
    event: CachedEvent;
    eventState?: EventState;
    user: { id: number };
    volunteers?: VolunteerAccess;
}

interface ResolvedVolunteerState {
    eventState: EventState;
    volunteerAccess: VolunteerAccess;
}

/**
 * Resolves individual volunteer schedules, team rosters, and visibility-filtered team summaries
 * for the schedule portal.
 */
export class VolunteerDirectory {
    readonly #context: VolunteerViewerContext;

    constructor(context: VolunteerViewerContext) {
        this.#context = context;
    }

    /**
     * Returns a volunteer's base profile and day-grouped schedule (shifts plus favourited events
     * when viewing oneself), enforcing `VolunteerAccess` visibility tiers.
     */
    async getSchedule(
        targetUserId: number,
        options?: {
            offerSettings?: Partial<Pick<
                Settings,
                'schedule-enable-shift-offers' | 'schedule-shift-offer-approval-cutoff-minutes'
            >>;
        },
    ): Promise<VolunteerScheduleData | undefined>
    {
        const { currentTime, event, user } = this.#context;
        const isSelf = targetUserId === user.id;

        const [ state, favouritedActivityIds, offerSettings, swapsEnabled ] = await Promise.all([
            this.#resolveState(),
            isSelf ? getFavouritedActivityIds(event.id, targetUserId) : Promise.resolve(undefined),
            isSelf
                ? (options?.offerSettings ?? readSettings([
                    'schedule-enable-shift-offers',
                    'schedule-shift-offer-approval-cutoff-minutes',
                ]))
                : Promise.resolve(undefined),
            readSetting('schedule-enable-shift-swaps'),
        ]);

        if (!state)
            return undefined;

        const { eventState, volunteerAccess } = state;
        const nowMs = currentTime.epochMilliseconds;
        const accessResult = volunteerAccess.queryVolunteer(targetUserId);
        const volunteer = eventState.volunteers.getVolunteer(targetUserId);
        const favouriteEntries = isSelf && favouritedActivityIds
            ? this.#collectFavouriteEntries(eventState, favouritedActivityIds, nowMs)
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
                notes: [],
                subtitle: event.shortName,
            };
        }

        const hasSwapEnabledTeam = !!swapsEnabled && volunteer.participations.some(
            participation => eventState.volunteers.getTeam(participation.teamId)?.enableShiftSwaps);
        const pendingSwaps = isSelf && hasSwapEnabledTeam
            ? await this.#loadPendingOutgoingSwaps(eventState, nowMs)
            : undefined;

        const shiftEntries = this.#collectVisibleShiftEntries(
            state, targetUserId, nowMs, {
                cutoffMinutes:
                    offerSettings?.['schedule-shift-offer-approval-cutoff-minutes'] ?? 30,
                isSelf,
                offersEnabled: !!offerSettings?.['schedule-enable-shift-offers'],
                pendingSwaps,
                swapsEnabled: !!swapsEnabled,
            });

        const sharedTeamIds = accessResult.level === 'shared-shift'
            ? accessResult.sharedTeamIds
            : undefined;

        return {
            accessLevel: accessResult.level,
            avatar: volunteer.avatar,
            canEditAvatar: accessResult.canEditAvatar,
            days: groupEntriesByDay([ ...shiftEntries, ...favouriteEntries ], eventState.timeZone),
            firstName: volunteer.firstName,
            hasFavourites: favouriteEntries.length > 0,
            hasShifts: shiftEntries.length > 0,
            id: volunteer.id,
            isSelf,
            name: volunteer.name,
            notes: this.#collectVisibleVolunteerNotes(eventState, volunteer, accessResult),
            phoneNumber: accessResult.canViewPhoneNumber ? volunteer.phoneNumber : undefined,
            subtitle: this.#formatVolunteerSubtitle(
                eventState, volunteer, accessResult, sharedTeamIds),
        };
    }

    /**
     * Returns visible volunteer team summaries for the signed-in viewer, ordered alphabetically by
     * team name. Excludes teams with no accepted volunteers.
     */
    async getTeams(): Promise<VolunteerTeamSummary[]> {
        const state = await this.#resolveState();
        if (!state)
            return [];

        const { eventState, volunteerAccess } = state;
        const activeUserIds = new Set<number>();
        for (const assignment of eventState.shifts.getActiveAssignmentsAt(
            this.#context.currentTime.epochMilliseconds))
        {
            if (volunteerAccess.canSeeShift(assignment.id))
                activeUserIds.add(assignment.userId);
        }

        const summaries: VolunteerTeamSummary[] = [];

        for (const team of eventState.volunteers.getTeams()) {
            if (!volunteerAccess.canSeeTeam(team.id))
                continue;

            const members = eventState.volunteers.getVolunteers({ teamId: team.id });
            if (!members.length)
                continue;

            const activeFirstNames: string[] = [];
            for (const member of members) {
                if (activeUserIds.has(member.id))
                    activeFirstNames.push(member.firstName);
            }
            activeFirstNames.sort(kNameCollator.compare);

            summaries.push({
                activeCount: activeFirstNames.length,
                activeFirstNames,
                colour: team.colourLight,
                isUserTeam: volunteerAccess.isMemberTeam(team.id),
                name: team.name,
                slug: team.slug,
                totalCount: members.length,
            });
        }

        return summaries;
    }

    /**
     * Returns volunteer team detail and live roster for `teamSlug` if the team exists and is
     * visible to the signed-in viewer, or `undefined` otherwise.
     */
    async getTeamDetail(teamSlug: string): Promise<VolunteerTeamDetail | undefined> {
        const state = await this.#resolveState();
        if (!state)
            return undefined;

        const { eventState, volunteerAccess } = state;
        const team = eventState.volunteers.getTeam(teamSlug);
        if (!team || !volunteerAccess.canSeeTeam(team.id))
            return undefined;

        return this.#buildTeamDetail(state, team);
    }

    async #resolveState(): Promise<ResolvedVolunteerState | undefined> {
        const eventState = this.#context.eventState ?? await getEventState(this.#context.event);
        if (!eventState)
            return undefined;

        const volunteerAccess = this.#context.volunteers ?? new VolunteerAccess(
            eventState, this.#context.user.id, this.#context.access, this.#context.event.slug);

        return { eventState, volunteerAccess };
    }

    #formatVolunteerSubtitle(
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

    #resolveShiftLocation(
        eventState: EventState,
        shift: EventShift): VolunteerShiftDetails['location']
    {
        const label = formatShiftLocationLabel(eventState, shift);
        if (!label || shift.locationId === undefined)
            return undefined;

        const hasProgramTimeslots =
            eventState.scheduleProgram.getTimeslotsForLocation(shift.locationId).length > 0;

        return {
            id: hasProgramTimeslots ? shift.locationId : undefined,
            label,
        };
    }

    #resolveVolunteerTeamId(
        volunteer: EventVolunteer,
        volunteerAccess: VolunteerAccess,
        shiftTeamId: number): number
    {
        let firstVisibleTeamId: number | undefined;
        let hasShiftTeam = false;

        for (const participation of volunteer.participations) {
            if (participation.teamId === shiftTeamId) {
                hasShiftTeam = true;
                if (volunteerAccess.canSeeTeam(shiftTeamId))
                    return shiftTeamId;
            } else if (firstVisibleTeamId === undefined &&
                volunteerAccess.canSeeTeam(participation.teamId))
            {
                firstVisibleTeamId = participation.teamId;
            }
        }

        if (firstVisibleTeamId !== undefined)
            return firstVisibleTeamId;

        if (hasShiftTeam)
            return shiftTeamId;

        return volunteer.participations[0]?.teamId ?? shiftTeamId;
    }

    #buildShiftPerson(
        { eventState, volunteerAccess }: ResolvedVolunteerState,
        otherAssignment: EventShiftAssignment,
        subjectAssignment: EventShiftAssignment,
        timing: 'from' | 'until'): VolunteerShiftPerson | undefined
    {
        const volunteer = eventState.volunteers.getVolunteer(otherAssignment.userId);
        if (!volunteer)
            return undefined;

        const teamId = this.#resolveVolunteerTeamId(
            volunteer, volunteerAccess, otherAssignment.teamId);
        const isCrossTeam = teamId !== subjectAssignment.teamId;
        const team = eventState.volunteers.getTeam(teamId);
        return {
            from: timing === 'from' && otherAssignment.startMs > subjectAssignment.startMs
                ? formatDate(toEventTime(otherAssignment.startMs, eventState.timeZone), 'HH:mm')
                : undefined,
            id: volunteer.id,
            isCrossTeam,
            name: volunteer.name,
            teamColour: team?.colourLight,
            teamName: isCrossTeam ? team?.name : undefined,
            until: timing === 'until'
                ? formatDate(toEventTime(otherAssignment.endMs, eventState.timeZone), 'HH:mm')
                : undefined,
        };
    }

    #collectShiftColleaguesAndRelief(
        state: ResolvedVolunteerState,
        assignment: EventShiftAssignment): {
        after: VolunteerShiftPerson[];
        colleagues: VolunteerShiftPerson[];
    } {
        const { after, colleagues } = state.eventState.shifts.getColleaguesAndRelief(
            assignment,
            other => state.volunteerAccess.canSeeShift(other.id) &&
                !state.eventState.shifts.getShift(other.shiftId)?.hideColleagues);

        const buildSortedPeople = (
            entries: readonly EventShiftAssignment[],
            mode: 'from' | 'until'): VolunteerShiftPerson[] =>
        {
            const people: VolunteerShiftPerson[] = [];
            for (const other of entries) {
                const person = this.#buildShiftPerson(state, other, assignment, mode);
                if (person)
                    people.push(person);
            }
            return people.sort((lhs, rhs) =>
                Number(lhs.isCrossTeam) - Number(rhs.isCrossTeam) ||
                kNameCollator.compare(lhs.name, rhs.name));
        };

        return {
            after: buildSortedPeople(after, 'until'),
            colleagues: buildSortedPeople(colleagues, 'from'),
        };
    }

    #hasSelfContinuation(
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

    async #loadPendingOutgoingSwaps(
        eventState: EventState, nowMs: number): Promise<Map<number, PendingShiftSwap>>
    {
        const { event, user } = this.#context;
        const rows = await db.selectFrom(tScheduleSwaps)
            .where(tScheduleSwaps.eventId.equals(event.id)
                .and(tScheduleSwaps.requesterUserId.equals(user.id))
                .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
            .select({
                requesterScheduleId: tScheduleSwaps.requesterScheduleId,
                swapId: tScheduleSwaps.swapId,
                swapToken: tScheduleSwaps.swapToken,
                targetScheduleId: tScheduleSwaps.targetScheduleId,
                targetUserId: tScheduleSwaps.targetUserId,
                teamId: tScheduleSwaps.teamId,
            })
            .executeSelectMany();

        const map = new Map<number, PendingShiftSwap>();
        const teamDomains = new Map<number, string | undefined>();
        for (const row of rows) {
            const req = eventState.shifts.getAssignment(row.requesterScheduleId);
            const tgt = eventState.shifts.getAssignment(row.targetScheduleId);
            if (!req || !tgt || req.startMs <= nowMs || tgt.startMs <= nowMs)
                continue;

            if (!teamDomains.has(row.teamId))
                teamDomains.set(row.teamId, (await getTeam(row.teamId))?.domain);

            const domain = teamDomains.get(row.teamId);
            const path = `/schedule/${event.slug}/swap/${row.swapToken}`;
            const time = formatTimeRange(
                toEventTime(tgt.startMs, eventState.timeZone),
                toEventTime(tgt.endMs, eventState.timeZone),
                { includeDay: true });

            map.set(row.requesterScheduleId, {
                swapId: row.swapId,
                swapUrl: domain ? `https://${domain}${path}` : path,
                targetName:
                    eventState.volunteers.getVolunteer(row.targetUserId)?.name ?? 'your teammate',
                targetShiftLabel: `${eventState.shifts.getShift(tgt.shiftId)?.name ?? 'Shift'} (${time})`,
            });
        }

        return map;
    }

    #computeShiftSwapState(
        eventState: EventState,
        viewerAssignments: readonly EventShiftAssignment[],
        targetAssignments: readonly EventShiftAssignment[],
        targetAssignment: EventShiftAssignment,
        nowMs: number): ShiftSwapState
    {
        if (targetAssignment.available || targetAssignment.offerRequestedMs !== undefined)
            return { eligible: false, reason: 'This shift is currently offered for cover.' };

        const isSameShift = (a: EventShiftAssignment, b: EventShiftAssignment) =>
            a.shiftId === b.shiftId && a.startMs === b.startMs && a.endMs === b.endMs;

        if (viewerAssignments.some(own => isSameShift(own, targetAssignment)))
            return { eligible: false, reason: 'You’re already on this shift.' };

        const overlaps = (
            list: readonly EventShiftAssignment[], a: EventShiftAssignment, excludeId: number) =>
            list.some(b => b.id !== excludeId && b.startMs < a.endMs && b.endMs > a.startMs);

        const candidates: ShiftSwapCandidate[] = [];
        for (const own of viewerAssignments) {
            if (own.teamId !== targetAssignment.teamId || own.startMs <= nowMs ||
                own.available || own.offerRequestedMs !== undefined ||
                isSameShift(own, targetAssignment))
            {
                continue;
            }
            const ownShift = eventState.shifts.getShift(own.shiftId);
            if (!ownShift?.countsContribution)
                continue;

            const start = toEventTime(own.startMs, eventState.timeZone);
            const end = toEventTime(own.endMs, eventState.timeZone);
            const logicalDate = getLogicalDate(start).toZonedDateTime(eventState.timeZone);
            const clock = formatTimeRange(start, end);
            candidates.push({
                assignmentId: own.id,
                clash: overlaps(viewerAssignments, targetAssignment, own.id) ||
                    overlaps(targetAssignments, own, targetAssignment.id),
                dayLabel: formatDate(logicalDate, 'dddd'),
                time: isAfterMidnight(start) ? `${clock} · after midnight` : clock,
                title: ownShift.name,
            });
        }

        if (!candidates.length)
            return { eligible: false, reason: 'You have no future shifts to trade.' };
        if (candidates.every(candidate => candidate.clash))
            return { eligible: false, reason: 'Overlaps with your schedule or has no compatible trade.' };

        return { candidates, eligible: true };
    }

    #collectVisibleShiftEntries(
        state: ResolvedVolunteerState,
        targetUserId: number,
        nowMs: number,
        options: {
            cutoffMinutes: number;
            isSelf: boolean;
            offersEnabled: boolean;
            pendingSwaps?: Map<number, PendingShiftSwap>;
            swapsEnabled: boolean;
        },
    ): VolunteerScheduleEntry[] {
        const { eventState, volunteerAccess } = state;
        const { scheduleProgram } = eventState;
        const entries: VolunteerScheduleEntry[] = [];
        const assignments = eventState.shifts.getAssignmentsForVolunteer(targetUserId);
        const viewerAssignments = !options.isSelf && options.swapsEnabled
            ? eventState.shifts.getAssignmentsForVolunteer(this.#context.user.id)
            : [];
        const locationCache = new Map<number, VolunteerShiftDetails['location']>();
        const cutoffMs = options.cutoffMinutes > 0 ? options.cutoffMinutes * 60 * 1000 : 0;

        for (const assignment of assignments) {
            if (!volunteerAccess.canSeeShift(assignment.id))
                continue;

            const shift = eventState.shifts.getShift(assignment.shiftId);
            if (!shift)
                continue;

            let location: VolunteerShiftDetails['location'];
            if (shift.locationId !== undefined) {
                if (!locationCache.has(shift.locationId)) {
                    locationCache.set(
                        shift.locationId, this.#resolveShiftLocation(eventState, shift));
                }
                location = locationCache.get(shift.locationId);
            }

            const start = toEventTime(assignment.startMs, eventState.timeZone);
            const end = toEventTime(assignment.endMs, eventState.timeZone);
            const { isPast, progress, state: timingState } = getTimeslotTiming(
                assignment.startMs, assignment.endMs, nowMs);
            const { after, colleagues } = shift.hideColleagues
                ? { after: [], colleagues: [] }
                : this.#collectShiftColleaguesAndRelief(state, assignment);

            const isFutureShift = timingState === 'default' && !isPast;
            const canOffer = options.isSelf && options.offersEnabled && isFutureShift;
            let requiresOfferApproval: boolean | undefined;
            if (canOffer) {
                requiresOfferApproval =
                    (cutoffMs > 0 && assignment.startMs - nowMs <= cutoffMs) ||
                    Boolean(eventState.volunteers.getTeam(assignment.teamId)?.shiftOfferApproval);
            }

            let offerStatus: ShiftOfferStatus | undefined;
            if (options.isSelf && isFutureShift) {
                if (assignment.available)
                    offerStatus = 'approved';
                else if (assignment.offerRequestedMs !== undefined)
                    offerStatus = 'pending';
            }

            const hideNoRelief =
                shift.isBackup || shift.hideColleagues ||
                    this.#hasSelfContinuation(assignment, assignments)
                    ? true
                    : undefined;

            const team = eventState.volunteers.getTeam(assignment.teamId);
            const swapState = !options.isSelf && options.swapsEnabled && isFutureShift &&
                shift.countsContribution && team?.enableShiftSwaps &&
                volunteerAccess.isMemberTeam(assignment.teamId)
                ? this.#computeShiftSwapState(
                    eventState, viewerAssignments, assignments, assignment, nowMs)
                : undefined;

            entries.push({
                activityId: scheduleProgram.getActivityIdForShift(shift.id),
                assignmentId: assignment.id,
                canOffer,
                endMs: assignment.endMs,
                fullTime: formatTimeRange(start, end, { includeDay: true }),
                isPast,
                offerStatus,
                pendingSwap: options.pendingSwaps?.get(assignment.id),
                progress,
                requiresOfferApproval,
                shiftDetails: {
                    after,
                    colleagues,
                    hideNoRelief,
                    location,
                },
                startMs: assignment.startMs,
                state: timingState,
                swapState,
                time: formatTimeRange(start, end),
                title: shift.name,
                type: 'shift',
            });
        }

        return entries;
    }

    #collectFavouriteEntries(
        eventState: EventState,
        favouritedActivityIds: ReadonlySet<number>,
        nowMs: number): VolunteerScheduleEntry[]
    {
        const { scheduleProgram } = eventState;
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

    #collectVisibleVolunteerNotes(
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

        notes.sort((lhs, rhs) => kNameCollator.compare(lhs.teamName, rhs.teamName));
        return notes;
    }

    #buildVolunteerSummary(
        { eventState, volunteerAccess }: ResolvedVolunteerState,
        team: EventTeam,
        volunteerState: VolunteerStateAtTime,
        localCurrentDate: Temporal.PlainDate): VolunteerSummary
    {
        const { volunteer } = volunteerState;
        const role = eventState.volunteers.getVolunteerRole(volunteer.id, team.id);

        let activeShift: string | undefined;
        let isBackup: boolean | undefined;
        let sawVisibleActive = false;

        for (const assignment of volunteerState.activeAssignments) {
            if (!volunteerAccess.canSeeShift(assignment.id))
                continue;

            const shift = eventState.shifts.getShift(assignment.shiftId);
            if (!sawVisibleActive) {
                sawVisibleActive = true;
                activeShift = shift?.name;
            }
            if (shift?.isBackup) {
                isBackup = true;
                break;
            }
        }

        let unavailableUntil: string | undefined;
        if (!activeShift && volunteerState.status === 'unavailable') {
            if (volunteerState.availableAgainAtMs === undefined) {
                unavailableUntil = 'indefinite';
            } else {
                const { sameLogicalDay, time: returnTime } = resolveTimeWithLogicalDay(
                    volunteerState.availableAgainAtMs, localCurrentDate, eventState.timeZone);
                unavailableUntil = formatDate(returnTime, sameLogicalDay ? 'HH:mm' : 'ddd HH:mm');
            }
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

    #buildTeamDetail(state: ResolvedVolunteerState, team: EventTeam): VolunteerTeamDetail {
        const { eventState, volunteerAccess } = state;
        const { currentTime } = this.#context;
        const states = eventState.at(currentTime).volunteers({ teamId: team.id });
        const localCurrentDate =
            getLogicalDate(toEventTime(currentTime.epochMilliseconds, eventState.timeZone));
        let activeCount = 0;
        const volunteers: VolunteerSummary[] = [];

        for (const volunteerState of states) {
            const summary = this.#buildVolunteerSummary(
                state, team, volunteerState, localCurrentDate);
            volunteers.push(summary);

            if (summary.activeShift !== undefined)
                activeCount++;
        }

        return {
            activeCount,
            colour: team.colourLight,
            isUserTeam: volunteerAccess.isMemberTeam(team.id),
            name: team.name,
            slug: team.slug,
            totalCount: states.length,
            volunteers,
        };
    }
}
