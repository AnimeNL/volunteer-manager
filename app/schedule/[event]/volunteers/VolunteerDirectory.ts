// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { AccessControl } from '@lib/auth/access';
import type { CachedEvent } from '@lib/cache';
import type { EventShift, EventShiftAssignment, EventState, EventTeam,
    EventVolunteer, VolunteerStateAtTime } from '@lib/event';
import type { PendingShiftSwap } from './ShiftSwapStore';
import type { VolunteerAccess, VolunteerAccessResult } from '../lib/access';
import { ShiftSwapStore } from './ShiftSwapStore';
import { formatDate } from '@lib/Temporal';
import { formatShiftLocationLabel, formatTimeRange, getLogicalDate, getTimeslotTiming,
    groupEntriesByDay, resolveTimeWithLogicalDay, toEventTime } from '../lib/programTime';
import { getFavouritedActivityIds } from '../lib/favourites';
import { type Settings, readSetting, readSettings } from '@lib/Settings';
import db, { type ShiftCategoryTone, kScheduleMutation, tScheduleLogs } from '@lib/database';

export type { PendingShiftSwap };

const kNameCollator = new Intl.Collator();

/**
 * Maximum number of colleagues displayed inline on a shift card before hiding the list and
 * relief notice altogether.
 */
const kMaxDisplayedColleagues = 12;

/**
 * Returns whether `shift` is a regular contributing shift eligible for offering or swapping.
 */
function isTransferableShift(shift: EventShift | undefined): shift is EventShift {
    return Boolean(shift?.countsContribution && !shift.categoryTone);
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
    teamColourDark?: string;
    teamName?: string;
    until?: string;
}

/**
 * Self-cancellation state for a volunteer's future self-offered backup shift.
 */
export type BackupCancelState = 'available' | 'past-cutoff';

/**
 * Two-step offer state for a volunteer's future assigned shift.
 */
export type ShiftOfferStatus = 'pending' | 'approved';

/**
 * Unified shift-offer action available on the signed-in volunteer's future shift.
 */
type ShiftOfferAction = 'chooser' | 'direct-offer' | 'past-cutoff';

/**
 * Available shift belonging to a teammate for swapping on the unified offer page.
 */
interface ShiftOfferAvailableShift {
    assignmentId: number;
    dayKey: string;
    dayLabel: string;
    fullTime: string;
    startMs: number;
    time: string;
    title: string;
}

/**
 * Teammate with at least one shift available for swapping on the unified offer page.
 */
export interface ShiftOfferTeammate {
    avatar?: string;
    firstName: string;
    id: number;
    name: string;
    role: string;
    roleLeader?: boolean;
    shifts: ShiftOfferAvailableShift[];
}

/**
 * Data payload rendered on `/schedule/[event]/schedule/offer/[id]`.
 */
export interface ShiftOfferPageData {
    assignmentId: number;
    canOfferToAnyone: boolean;
    canSwap: boolean;
    closedWithinCutoff: boolean;
    cutoffMinutes: number;
    days: SwapRosterDay[];
    fullTime: string;
    omittedTeammatesCount: number;
    requiresOfferApproval: boolean;
    teamName: string;
    teammates: ShiftOfferTeammate[];
    title: string;
}

/**
 * Outcome of loading `/schedule/[event]/schedule/offer/[id]` for an assignment.
 */
type ShiftOfferLookupResult =
    | { status: 'active-state' }
    | { data: ShiftOfferPageData; status: 'ready' };

/**
 * Expandable operational details for a scheduled shift on a volunteer's schedule.
 */
export interface VolunteerShiftDetails {
    after: VolunteerShiftPerson[];
    colleagues: VolunteerShiftPerson[];
    hideColleagues?: boolean;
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
        backupCancelState?: BackupCancelState;
        canOffer?: boolean;
        categoryTone?: ShiftCategoryTone;
        endMs: number;
        fullTime?: string;
        isPast: boolean;
        isSoleBackupCover?: boolean;
        offerAction?: ShiftOfferAction;
        offerStatus?: ShiftOfferStatus;
        pendingSwap?: PendingShiftSwap;
        progress: number | undefined;
        requiresOfferApproval?: boolean;
        shiftDetails: VolunteerShiftDetails;
        startMs: number;
        state: 'active' | 'default' | 'past';
        swapTeamSlug?: string;
        teamName?: string;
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
    teamColourDark: string;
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
    hasScheduledTeam: boolean;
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
    colourDark: string;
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
 * Single shift belonging to a teammate that can be traded for the viewer's target shift.
 */
interface SwapCompatibleShift {
    assignmentId: number;
    dayKey: string;
    dayLabel: string;
    fullTime: string;
    startMs: number;
    time: string;
    title: string;
}

/**
 * Teammate with at least one shift compatible for swapping with the viewer's selected shift.
 */
export interface SwapCompatibleTeammate {
    avatar?: string;
    firstName: string;
    id: number;
    name: string;
    role: string;
    roleLeader?: boolean;
    shifts: SwapCompatibleShift[];
}

/**
 * Logical festival day containing at least one compatible swap shift.
 */
interface SwapRosterDay {
    dateKey: string;
    label: string;
}

/**
 * Swap-compatible teammate roster and fallback offer metadata for `/volunteers/teams/[team]?swap=`.
 */
export interface SwapRosterData {
    days: SwapRosterDay[];
    offerInfo: {
        canOffer: boolean;
        fullTime: string;
        requiresOfferApproval: boolean;
        title: string;
    };
    swapAssignmentId: number;
    teammates: SwapCompatibleTeammate[];
    viewerId: number;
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
    volunteers: VolunteerAccess;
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
                'schedule-enable-shift-offers' | 'schedule-shift-offer-cutoff-minutes'
            >>;
        },
    ): Promise<VolunteerScheduleData | undefined>
    {
        const { currentTime, event, user } = this.#context;
        const isSelf = targetUserId === user.id;

        const [ favouritedActivityIds, offerSettings, swapsEnabled ] = await Promise.all([
            isSelf ? getFavouritedActivityIds(event.id, targetUserId) : Promise.resolve(undefined),
            isSelf
                ? (options?.offerSettings ?? readSettings([
                    'schedule-enable-shift-offers',
                    'schedule-shift-offer-cutoff-minutes',
                ]))
                : Promise.resolve(undefined),
            readSetting('schedule-enable-shift-swaps'),
        ]);

        const state = this.#resolveState();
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
                hasScheduledTeam: false,
                hasShifts: false,
                isSelf: true,
                name: 'Your schedule',
                notes: [],
                subtitle: event.shortName,
            };
        }

        const viewerHasSwapEnabledTeam = !!swapsEnabled && eventState.volunteers.getTeams().some(
            team => team.enableShiftSwaps && volunteerAccess.isMemberTeam(team.id));
        const swapStore = viewerHasSwapEnabledTeam
            ? new ShiftSwapStore(event, eventState, nowMs)
            : undefined;
        const futureBackupIds = isSelf
            ? eventState.shifts.getAssignmentsForVolunteer(targetUserId)
                .filter(assignment =>
                    assignment.startMs > nowMs &&
                    volunteerAccess.canSeeShift(assignment.id) &&
                    eventState.shifts.getShift(assignment.shiftId)?.isBackup)
                .map(assignment => assignment.id)
            : [];
        const [ pendingSwaps, selfOfferedBackupIds ] = await Promise.all([
            isSelf && swapStore
                ? swapStore.getPendingOutgoingSwaps(user.id)
                : Promise.resolve(undefined),
            futureBackupIds.length > 0
                ? db.selectFrom(tScheduleLogs)
                    .where(tScheduleLogs.eventId.equals(event.id)
                        .and(tScheduleLogs.scheduleId.in(futureBackupIds))
                        .and(tScheduleLogs.mutation.equals(kScheduleMutation.Created))
                        .and(tScheduleLogs.mutationUserId.equals(user.id))
                        .and(tScheduleLogs.mutationAfterUserId.equals(user.id)))
                    .selectOneColumn(tScheduleLogs.scheduleId)
                    .executeSelectMany()
                    .then(ids => new Set(ids))
                : Promise.resolve(undefined),
        ]);

        const shiftEntries = this.#collectVisibleShiftEntries(
            state, targetUserId, nowMs, {
                cutoffMinutes:
                    offerSettings?.['schedule-shift-offer-cutoff-minutes'] ?? 30,
                isSelf,
                offersEnabled: !!offerSettings?.['schedule-enable-shift-offers'],
                pendingSwaps,
                selfOfferedBackupIds,
                swapsEnabled: !!swapsEnabled,
            });

        const sharedTeamIds = accessResult.level === 'shared-shift'
            ? accessResult.sharedTeamIds
            : undefined;
        const visibleTeamIds = isSelf
            ? undefined
            : (accessResult.level === 'full'
                ? accessResult.visibleTeamIds
                : accessResult.sharedTeamIds);
        const hasScheduledTeam = volunteer.participations.some(participation =>
            (!visibleTeamIds || visibleTeamIds.has(participation.teamId)) &&
            !!eventState.volunteers.getTeam(participation.teamId)?.enableScheduling);

        return {
            accessLevel: accessResult.level,
            avatar: volunteer.avatar,
            canEditAvatar: accessResult.canEditAvatar,
            days: groupEntriesByDay([ ...shiftEntries, ...favouriteEntries ], eventState.timeZone),
            firstName: volunteer.firstName,
            hasFavourites: favouriteEntries.length > 0,
            hasScheduledTeam,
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
    getTeams(): VolunteerTeamSummary[] {
        const state = this.#resolveState();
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
                colourDark: team.colourDark,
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
    getTeamDetail(teamSlug: string): VolunteerTeamDetail | undefined {
        const state = this.#resolveState();
        if (!state)
            return undefined;

        const { eventState, volunteerAccess } = state;
        const team = eventState.volunteers.getTeam(teamSlug);
        if (!team || !volunteerAccess.canSeeTeam(team.id))
            return undefined;

        return this.#buildTeamDetail(state, team);
    }

    /**
     * Returns alphabetically sorted teammates on `teamSlug` who have at least one future shift
     * compatible for swapping with `swapAssignmentId`, omitting self and non-compatible teammates.
     */
    async getSwapRoster(
        teamSlug: string,
        swapAssignmentId: number,
    ): Promise<SwapRosterData | undefined>
    {
        const state = this.#resolveState();
        if (!state)
            return undefined;

        const { eventState, volunteerAccess } = state;
        const { currentTime, event, user } = this.#context;
        const nowMs = currentTime.epochMilliseconds;

        const team = eventState.volunteers.getTeam(teamSlug);
        if (!team?.enableShiftSwaps || !volunteerAccess.canSeeTeam(team.id))
            return undefined;

        const swapAssignment = eventState.shifts.getAssignment(swapAssignmentId);
        const swapShift = swapAssignment
            ? eventState.shifts.getShift(swapAssignment.shiftId)
            : undefined;
        if (!swapAssignment ||
            !isTransferableShift(swapShift) ||
            swapAssignment.userId !== user.id ||
            swapAssignment.teamId !== team.id ||
            swapAssignment.startMs <= nowMs ||
            swapAssignment.available ||
            swapAssignment.offerRequestedMs !== undefined)
        {
            return undefined;
        }

        const [ settings, pendingSwapTargets ] = await Promise.all([
            readSettings([
                'schedule-enable-shift-offers',
                'schedule-enable-shift-swaps',
                'schedule-shift-offer-cutoff-minutes',
            ]),
            new ShiftSwapStore(event, eventState, nowMs).getPendingOutgoingSwapTargets(user.id),
        ]);

        if (!settings['schedule-enable-shift-swaps'] || pendingSwapTargets.has(swapAssignmentId))
            return undefined;

        const cutoffMinutes = settings['schedule-shift-offer-cutoff-minutes'] ?? 30;
        const withinCutoff =
            cutoffMinutes > 0 && swapAssignment.startMs - nowMs <= cutoffMinutes * 60 * 1000;

        const swapStart = toEventTime(swapAssignment.startMs, eventState.timeZone);
        const swapEnd = toEventTime(swapAssignment.endMs, eventState.timeZone);
        const offerInfo = {
            canOffer: Boolean(settings['schedule-enable-shift-offers']) && !withinCutoff,
            fullTime: formatTimeRange(swapStart, swapEnd, { includeDay: true }),
            requiresOfferApproval: Boolean(team.shiftOfferApproval),
            title: swapShift.name,
        };

        const viewerAssignments = eventState.shifts.getAssignmentsForVolunteer(user.id);
        const dayMap = new Map<string, string>();
        const teammates: SwapCompatibleTeammate[] = [];

        for (const volunteer of eventState.volunteers.getVolunteers({ teamId: team.id })) {
            if (volunteer.id === user.id)
                continue;

            const teammateAssignments = eventState.shifts.getAssignmentsForVolunteer(volunteer.id);
            const compatibleShifts: SwapCompatibleShift[] = [];

            for (const assignment of teammateAssignments) {
                if (assignment.teamId !== team.id ||
                    assignment.startMs <= nowMs ||
                    assignment.available ||
                    assignment.offerRequestedMs !== undefined ||
                    !volunteerAccess.canSeeShift(assignment.id))
                {
                    continue;
                }

                const shift = eventState.shifts.getShift(assignment.shiftId);
                if (!isTransferableShift(shift))
                    continue;

                const isSameShift = assignment.shiftId === swapAssignment.shiftId &&
                    assignment.startMs === swapAssignment.startMs &&
                    assignment.endMs === swapAssignment.endMs;
                if (isSameShift)
                    continue;

                if (this.#hasOverlap(
                    viewerAssignments, assignment.startMs, assignment.endMs, swapAssignment.id) ||
                    this.#hasOverlap(
                        teammateAssignments, swapAssignment.startMs, swapAssignment.endMs,
                        assignment.id))
                {
                    continue;
                }

                const start = toEventTime(assignment.startMs, eventState.timeZone);
                const end = toEventTime(assignment.endMs, eventState.timeZone);
                const logicalDate = getLogicalDate(start);
                const dayKey = logicalDate.toString();
                const dayLabel = formatDate(logicalDate, 'ddd');
                dayMap.set(dayKey, dayLabel);

                compatibleShifts.push({
                    assignmentId: assignment.id,
                    dayKey,
                    dayLabel,
                    fullTime: formatTimeRange(start, end, { includeDay: true }),
                    startMs: assignment.startMs,
                    time: formatTimeRange(start, end),
                    title: shift.name,
                });
            }

            if (!compatibleShifts.length)
                continue;

            compatibleShifts.sort((lhs, rhs) => lhs.startMs - rhs.startMs);
            const role = eventState.volunteers.getVolunteerRole(volunteer.id, team.id);
            teammates.push({
                avatar: volunteer.avatar,
                firstName: volunteer.firstName,
                id: volunteer.id,
                name: volunteer.name,
                role: role?.name ?? team.title,
                roleLeader: role?.isLeader ? true : undefined,
                shifts: compatibleShifts,
            });
        }

        teammates.sort((lhs, rhs) => kNameCollator.compare(lhs.name, rhs.name));
        const days = [ ...dayMap.entries() ]
            .sort(([ lhs ], [ rhs ]) => lhs.localeCompare(rhs))
            .map(([ dateKey, label ]) => ({ dateKey, label }));

        return {
            days,
            offerInfo,
            swapAssignmentId,
            teammates,
            viewerId: user.id,
        };
    }

    /**
     * Loads the unified shift-offer and teammate-swap data for `assignmentId` owned by the
     * signed-in volunteer, or returns `{ status: 'active-state' }` when an offer or pending swap
     * already exists. Returns `undefined` when the assignment is missing or ineligible.
     */
    async getShiftOfferData(assignmentId: number): Promise<ShiftOfferLookupResult | undefined> {
        const state = this.#resolveState();
        if (!state)
            return undefined;

        const { eventState, volunteerAccess } = state;
        const { currentTime, event, user } = this.#context;
        const nowMs = currentTime.epochMilliseconds;

        const assignment = eventState.shifts.getAssignment(assignmentId);
        const shift = assignment ? eventState.shifts.getShift(assignment.shiftId) : undefined;
        const team = assignment ? eventState.volunteers.getTeam(assignment.teamId) : undefined;

        if (!assignment ||
            !isTransferableShift(shift) ||
            assignment.userId !== user.id ||
            assignment.startMs <= nowMs ||
            !team ||
            !volunteerAccess.canSeeTeam(team.id))
        {
            return undefined;
        }

        const [ settings, hasPendingSwap ] = await Promise.all([
            readSettings([
                'schedule-enable-shift-offers',
                'schedule-enable-shift-swaps',
                'schedule-shift-offer-cutoff-minutes',
            ]),
            new ShiftSwapStore(event, eventState, nowMs).hasPendingOutgoingSwap(
                user.id, assignment.id),
        ]);

        if (assignment.available || assignment.offerRequestedMs !== undefined || hasPendingSwap)
            return { status: 'active-state' };

        const offersEnabled = Boolean(settings['schedule-enable-shift-offers']);
        const canSwap = Boolean(settings['schedule-enable-shift-swaps'] && team.enableShiftSwaps);
        const cutoffMinutes = settings['schedule-shift-offer-cutoff-minutes'] ?? 30;
        const withinCutoff =
            cutoffMinutes > 0 && assignment.startMs - nowMs <= cutoffMinutes * 60 * 1000;
        const canOfferToAnyone = offersEnabled && !withinCutoff;
        const closedWithinCutoff = offersEnabled && withinCutoff;

        if (!canOfferToAnyone && !canSwap)
            return undefined;

        const start = toEventTime(assignment.startMs, eventState.timeZone);
        const end = toEventTime(assignment.endMs, eventState.timeZone);
        const fullTime = formatTimeRange(start, end, { includeDay: true });

        const { days, omittedTeammatesCount, teammates } = canSwap
            ? this.#collectAvailableSwapTeammates(state, team, assignment, nowMs)
            : { days: [], omittedTeammatesCount: 0, teammates: [] };

        return {
            status: 'ready',
            data: {
                assignmentId: assignment.id,
                canOfferToAnyone,
                canSwap,
                closedWithinCutoff,
                cutoffMinutes,
                days,
                fullTime,
                omittedTeammatesCount,
                requiresOfferApproval: Boolean(team.shiftOfferApproval),
                teamName: team.name,
                teammates,
                title: shift.name,
            },
        };
    }

    #collectAvailableSwapTeammates(
        state: ResolvedVolunteerState,
        team: EventTeam,
        targetAssignment: EventShiftAssignment,
        nowMs: number,
    ): {
        days: SwapRosterDay[];
        omittedTeammatesCount: number;
        teammates: ShiftOfferTeammate[];
    } {
        const { eventState, volunteerAccess } = state;
        const viewerId = this.#context.user.id;
        const viewerAssignments = eventState.shifts.getAssignmentsForVolunteer(viewerId);
        const dayMap = new Map<string, string>();
        const teammates: ShiftOfferTeammate[] = [];
        let totalOtherTeammates = 0;

        for (const volunteer of eventState.volunteers.getVolunteers({ teamId: team.id })) {
            if (volunteer.id === viewerId)
                continue;

            totalOtherTeammates++;

            const teammateAssignments = eventState.shifts.getAssignmentsForVolunteer(volunteer.id);
            const availableShifts: ShiftOfferAvailableShift[] = [];

            for (const assignment of teammateAssignments) {
                if (assignment.teamId !== team.id ||
                    assignment.startMs <= nowMs ||
                    assignment.available ||
                    assignment.offerRequestedMs !== undefined ||
                    !volunteerAccess.canSeeShift(assignment.id))
                {
                    continue;
                }

                const shift = eventState.shifts.getShift(assignment.shiftId);
                if (!isTransferableShift(shift))
                    continue;

                const isSameShift = assignment.shiftId === targetAssignment.shiftId &&
                    assignment.startMs === targetAssignment.startMs &&
                    assignment.endMs === targetAssignment.endMs;
                if (isSameShift)
                    continue;

                if (this.#hasOverlap(
                    viewerAssignments, assignment.startMs, assignment.endMs, targetAssignment.id) ||
                    this.#hasOverlap(
                        teammateAssignments, targetAssignment.startMs, targetAssignment.endMs,
                        assignment.id))
                {
                    continue;
                }

                const start = toEventTime(assignment.startMs, eventState.timeZone);
                const end = toEventTime(assignment.endMs, eventState.timeZone);
                const logicalDate = getLogicalDate(start);
                const dayKey = logicalDate.toString();
                const dayLabel = formatDate(logicalDate, 'ddd');
                dayMap.set(dayKey, dayLabel);

                availableShifts.push({
                    assignmentId: assignment.id,
                    dayKey,
                    dayLabel,
                    fullTime: formatTimeRange(start, end, { includeDay: true }),
                    startMs: assignment.startMs,
                    time: formatTimeRange(start, end),
                    title: shift.name,
                });
            }

            if (!availableShifts.length)
                continue;

            availableShifts.sort((lhs, rhs) => lhs.startMs - rhs.startMs);
            const role = eventState.volunteers.getVolunteerRole(volunteer.id, team.id);
            teammates.push({
                avatar: volunteer.avatar,
                firstName: volunteer.firstName,
                id: volunteer.id,
                name: volunteer.name,
                role: role?.name ?? team.title,
                roleLeader: role?.isLeader ? true : undefined,
                shifts: availableShifts,
            });
        }

        teammates.sort((lhs, rhs) => kNameCollator.compare(lhs.name, rhs.name));
        const days = [ ...dayMap.entries() ]
            .sort(([ lhs ], [ rhs ]) => lhs.localeCompare(rhs))
            .map(([ dateKey, label ]) => ({ dateKey, label }));

        return {
            days,
            omittedTeammatesCount: totalOtherTeammates - teammates.length,
            teammates,
        };
    }

    #resolveState(): ResolvedVolunteerState | undefined {
        const { eventState, volunteers } = this.#context;
        if (!eventState)
            return undefined;

        return { eventState, volunteerAccess: volunteers };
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
            teamColourDark: team?.colourDark,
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

    #hasOverlap(
        list: readonly EventShiftAssignment[],
        startMs: number,
        endMs: number,
        excludeId: number): boolean
    {
        return list.some(candidate =>
            candidate.id !== excludeId &&
            candidate.startMs < endMs &&
            candidate.endMs > startMs);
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
            selfOfferedBackupIds?: ReadonlySet<number>;
            swapsEnabled: boolean;
        },
    ): VolunteerScheduleEntry[] {
        const { eventState, volunteerAccess } = state;
        const { scheduleProgram } = eventState;
        const entries: VolunteerScheduleEntry[] = [];
        const assignments = eventState.shifts.getAssignmentsForVolunteer(targetUserId);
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
            const hideColleagues =
                shift.hideColleagues || colleagues.length > kMaxDisplayedColleagues;

            const isFutureShift = timingState === 'default' && !isPast;
            let offerStatus: ShiftOfferStatus | undefined;
            if (options.isSelf && isFutureShift) {
                if (assignment.available)
                    offerStatus = 'approved';
                else if (assignment.offerRequestedMs !== undefined)
                    offerStatus = 'pending';
            }

            const isSelfOfferedBackup =
                options.isSelf &&
                isFutureShift &&
                !offerStatus &&
                !!options.selfOfferedBackupIds?.has(assignment.id);
            const withinCutoff = cutoffMs > 0 && assignment.startMs - nowMs <= cutoffMs;
            let backupCancelState: BackupCancelState | undefined;
            let isSoleBackupCover: boolean | undefined;
            if (isSelfOfferedBackup) {
                backupCancelState = withinCutoff ? 'past-cutoff' : 'available';
                if (!withinCutoff) {
                    const hasOtherBackup = eventState.shifts.getOverlappingAssignments(
                        assignment.startMs, assignment.endMs, { teamId: assignment.teamId })
                        .some(other =>
                            other.userId !== assignment.userId &&
                            eventState.shifts.getShift(other.shiftId)?.isBackup);
                    if (!hasOtherBackup)
                        isSoleBackupCover = true;
                }
            }

            const canOffer = options.isSelf && options.offersEnabled && isFutureShift &&
                !isSelfOfferedBackup && !withinCutoff && isTransferableShift(shift);
            let requiresOfferApproval: boolean | undefined;
            if (canOffer) {
                requiresOfferApproval =
                    Boolean(eventState.volunteers.getTeam(assignment.teamId)?.shiftOfferApproval);
            }

            const hideNoRelief =
                shift.isBackup || hideColleagues ||
                    this.#hasSelfContinuation(assignment, assignments)
                    ? true
                    : undefined;

            const team = eventState.volunteers.getTeam(assignment.teamId);
            const pendingSwap = options.pendingSwaps?.get(assignment.id);
            const swapTeamSlug = options.isSelf && options.swapsEnabled && isFutureShift &&
                isTransferableShift(shift) && team?.enableShiftSwaps &&
                !offerStatus && !pendingSwap
                ? team.slug
                : undefined;

            let offerAction: ShiftOfferAction | undefined;
            if (options.isSelf && isFutureShift && !isSelfOfferedBackup &&
                isTransferableShift(shift) && !offerStatus && !pendingSwap)
            {
                if (options.swapsEnabled && team?.enableShiftSwaps)
                    offerAction = 'chooser';
                else if (options.offersEnabled && !withinCutoff)
                    offerAction = 'direct-offer';
                else if (options.offersEnabled && withinCutoff)
                    offerAction = 'past-cutoff';
            }

            entries.push({
                activityId: scheduleProgram.getActivityIdForShift(shift.id),
                assignmentId: assignment.id,
                backupCancelState,
                canOffer,
                categoryTone: shift.categoryTone,
                endMs: assignment.endMs,
                fullTime: formatTimeRange(start, end, { includeDay: true }),
                isPast,
                isSoleBackupCover,
                offerAction,
                offerStatus,
                pendingSwap,
                progress,
                requiresOfferApproval,
                shiftDetails: {
                    after,
                    colleagues: hideColleagues ? [ /* none */ ] : colleagues,
                    hideColleagues: hideColleagues ? true : undefined,
                    hideNoRelief,
                    location,
                },
                startMs: assignment.startMs,
                state: timingState,
                swapTeamSlug,
                teamName: team?.name,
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
                teamColourDark: team.colourDark,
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
            colourDark: team.colourDark,
            isUserTeam: volunteerAccess.isMemberTeam(team.id),
            name: team.name,
            slug: team.slug,
            totalCount: states.length,
            volunteers,
        };
    }
}
