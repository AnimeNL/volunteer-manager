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
import { formatProgramLocationLabel, formatShiftLocationLabel, formatTimeRange, getLogicalDate,
    getTimeslotTiming, groupEntriesByDay, resolveTimeWithLogicalDay, toEventTime }
    from '../lib/programTime';
import { getFavouritedActivityIds } from '../lib/favourites';
import { selectSelfCreatedScheduleIds } from './shiftMutationDb';
import { type Settings, readSetting, readSettings } from '@lib/Settings';
import db, { type ShiftCategoryTone } from '@lib/database';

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
type BackupCancelState = 'available' | 'past-cutoff';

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
    days: ShiftOfferDay[];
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

interface VolunteerScheduleEntryBase {
    activityId?: number;
    endMs: number;
    isPast: boolean;
    progress: number | undefined;
    startMs: number;
    state: 'active' | 'default' | 'past';
    time: string;
    title: string;
}

/**
 * Single shift entry displayed on a volunteer's schedule.
 */
export interface VolunteerShiftEntry extends VolunteerScheduleEntryBase {
    assignmentId: number;
    backupCancelState?: BackupCancelState;
    categoryTone?: ShiftCategoryTone;
    fullTime?: string;
    isSoleBackupCover?: boolean;
    offerAction?: ShiftOfferAction;
    offerStatus?: ShiftOfferStatus;
    pendingSwap?: PendingShiftSwap;
    requiresOfferApproval?: boolean;
    shiftDetails: VolunteerShiftDetails;
    teamName?: string;
    type: 'shift';
}

/**
 * Single shift or favourited programme entry displayed on a volunteer's schedule.
 */
export type VolunteerScheduleEntry =
    | VolunteerShiftEntry
    | (VolunteerScheduleEntryBase & {
        activityId: number;
        clash?: {
            time: string;
            title: string;
        };
        location?: string;
        timeslotId: number;
        type: 'favourite';
    });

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
    backupUntil?: string;
    id: number;
    isBackup?: boolean;
    leaderRole?: string;
    name: string;
    nextShiftAt?: string;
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
 * Logical festival day containing at least one available swap shift.
 */
interface ShiftOfferDay {
    dateKey: string;
    label: string;
    shortLabel: string;
}

interface VolunteerViewerContext {
    access: AccessControl;
    currentTime: Temporal.ZonedDateTime;
    event: CachedEvent;
    eventState?: EventState;
    user: { id: number };
    volunteers: VolunteerAccess;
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
        const { currentTime, event, eventState, user, volunteers: volunteerAccess } = this.#context;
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

        if (!eventState)
            return undefined;

        const nowMs = currentTime.epochMilliseconds;
        const accessResult = volunteerAccess.queryVolunteer(targetUserId);
        const volunteer = eventState.volunteers.getVolunteer(targetUserId);

        if (!accessResult || !volunteer) {
            if (!isSelf)
                return undefined;

            const favouriteEntries = favouritedActivityIds
                ? this.#collectFavouriteEntries(eventState, favouritedActivityIds, nowMs)
                : [];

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
                ? selectSelfCreatedScheduleIds(
                    db, event.id, user.id, futureBackupIds)
                : Promise.resolve(undefined),
        ]);

        const shiftEntries = this.#collectVisibleShiftEntries(
            eventState, volunteerAccess, targetUserId, nowMs, {
                cutoffMinutes:
                    offerSettings?.['schedule-shift-offer-cutoff-minutes'] ?? 30,
                isSelf,
                offersEnabled: !!offerSettings?.['schedule-enable-shift-offers'],
                pendingSwaps,
                selfOfferedBackupIds,
                swapsEnabled: !!swapsEnabled,
            });
        const favouriteEntries = isSelf && favouritedActivityIds
            ? this.#collectFavouriteEntries(
                eventState, favouritedActivityIds, nowMs, shiftEntries)
            : [];

        const sharedTeamIds = accessResult.level === 'shared-shift'
            ? accessResult.sharedTeamIds
            : undefined;
        const visibleTeamIds = accessResult.level === 'full'
            ? accessResult.visibleTeamIds
            : sharedTeamIds;
        const scheduledTeamFilter = isSelf ? undefined : visibleTeamIds;
        const hasScheduledTeam = volunteer.participations.some(participation =>
            (!scheduledTeamFilter || scheduledTeamFilter.has(participation.teamId)) &&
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
                eventState, volunteer, accessResult, visibleTeamIds, sharedTeamIds),
        };
    }

    /**
     * Returns visible volunteer team summaries for the signed-in viewer, ordered alphabetically by
     * team name. Excludes teams with no accepted volunteers.
     */
    getTeams(): VolunteerTeamSummary[] {
        const { currentTime, eventState, volunteers: volunteerAccess } = this.#context;
        if (!eventState)
            return [];

        const activeUserIds = new Set<number>();
        for (const assignment of eventState.shifts.getActiveAssignmentsAt(
            currentTime.epochMilliseconds))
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
        const { currentTime, eventState, volunteers: volunteerAccess } = this.#context;
        if (!eventState)
            return undefined;

        const team = eventState.volunteers.getTeam(teamSlug);
        if (!team || !volunteerAccess.canSeeTeam(team.id))
            return undefined;

        const states = eventState.at(currentTime).volunteers({ teamId: team.id });
        const nowMs = currentTime.epochMilliseconds;
        const localCurrentDate = getLogicalDate(toEventTime(nowMs, eventState.timeZone));
        let activeCount = 0;
        const volunteers: VolunteerSummary[] = [];

        for (const volunteerState of states) {
            const summary = this.#buildVolunteerSummary(
                eventState, volunteerAccess, team, volunteerState, nowMs, localCurrentDate);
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

    /**
     * Loads the unified shift-offer and teammate-swap data for `assignmentId` owned by the
     * signed-in volunteer, or returns `{ status: 'active-state' }` when an offer or pending swap
     * already exists. Returns `undefined` when the assignment is missing or ineligible.
     */
    async getShiftOfferData(assignmentId: number): Promise<ShiftOfferLookupResult | undefined> {
        const { currentTime, event, eventState, user, volunteers: volunteerAccess } = this.#context;
        if (!eventState)
            return undefined;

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

        const fullTime = this.#formatRange(
            eventState.timeZone, assignment.startMs, assignment.endMs, true);

        const { days, omittedTeammatesCount, teammates } = canSwap
            ? this.#collectAvailableSwapTeammates(eventState, volunteerAccess, team, assignment,
                nowMs)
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
        eventState: EventState,
        volunteerAccess: VolunteerAccess,
        team: EventTeam,
        targetAssignment: EventShiftAssignment,
        nowMs: number,
    ): {
        days: ShiftOfferDay[];
        omittedTeammatesCount: number;
        teammates: ShiftOfferTeammate[];
    } {
        const viewerId = this.#context.user.id;
        const dayMap = new Map<string, { label: string; shortLabel: string }>();
        const teammates: ShiftOfferTeammate[] = [];
        let totalOtherTeammates = 0;

        for (const volunteer of eventState.volunteers.getVolunteers({ teamId: team.id })) {
            if (volunteer.id === viewerId)
                continue;

            totalOtherTeammates++;

            const availableShifts: ShiftOfferAvailableShift[] = [];

            for (const assignment of eventState.shifts.getAssignmentsForVolunteer(volunteer.id)) {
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

                if (ShiftSwapStore.hasOverlappingAssignment(
                    eventState, viewerId, assignment.startMs, assignment.endMs,
                    targetAssignment.id) ||
                    ShiftSwapStore.hasOverlappingAssignment(
                        eventState, volunteer.id, targetAssignment.startMs, targetAssignment.endMs,
                        assignment.id))
                {
                    continue;
                }

                const start = toEventTime(assignment.startMs, eventState.timeZone);
                const logicalDate = getLogicalDate(start);
                const dayKey = logicalDate.toString();
                if (!dayMap.has(dayKey)) {
                    dayMap.set(dayKey, {
                        label: formatDate(logicalDate, 'dddd'),
                        shortLabel: formatDate(logicalDate, 'ddd'),
                    });
                }

                availableShifts.push({
                    assignmentId: assignment.id,
                    dayKey,
                    dayLabel: formatDate(logicalDate, 'dddd'),
                    fullTime: this.#formatRange(
                        eventState.timeZone, assignment.startMs, assignment.endMs, true),
                    startMs: assignment.startMs,
                    time: this.#formatRange(
                        eventState.timeZone, assignment.startMs, assignment.endMs),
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
            .map(([ dateKey, labels ]) => ({ dateKey, ...labels }));

        return {
            days,
            omittedTeammatesCount: totalOtherTeammates - teammates.length,
            teammates,
        };
    }

    #formatRange(
        timeZone: string, startMs: number, endMs: number, includeDay = false): string
    {
        return formatTimeRange(
            toEventTime(startMs, timeZone),
            toEventTime(endMs, timeZone),
            includeDay ? { includeDay: true } : undefined);
    }

    #formatVolunteerSubtitle(
        eventState: EventState,
        volunteer: EventVolunteer,
        accessResult: VolunteerAccessResult,
        visibleTeamIds?: ReadonlySet<number>,
        sharedTeamIds?: ReadonlySet<number>): string
    {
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
        eventState: EventState,
        volunteerAccess: VolunteerAccess,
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
        eventState: EventState,
        volunteerAccess: VolunteerAccess,
        assignment: EventShiftAssignment): {
        after: VolunteerShiftPerson[];
        colleagues: VolunteerShiftPerson[];
    } {
        const { after, colleagues } = eventState.shifts.getColleaguesAndRelief(
            assignment,
            other => volunteerAccess.canSeeShift(other.id) &&
                !eventState.shifts.getShift(other.shiftId)?.hideColleagues);

        const buildSortedPeople = (
            entries: readonly EventShiftAssignment[],
            mode: 'from' | 'until'): VolunteerShiftPerson[] =>
        {
            const people: VolunteerShiftPerson[] = [];
            for (const other of entries) {
                const person = this.#buildShiftPerson(
                    eventState, volunteerAccess, other, assignment, mode);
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

    #collectVisibleShiftEntries(
        eventState: EventState,
        volunteerAccess: VolunteerAccess,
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
    ): VolunteerShiftEntry[] {
        const { scheduleProgram } = eventState;
        const entries: VolunteerShiftEntry[] = [];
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

            const { isPast, progress, state: timingState } = getTimeslotTiming(
                assignment.startMs, assignment.endMs, nowMs);
            const { after, colleagues } = shift.hideColleagues
                ? { after: [], colleagues: [] }
                : this.#collectShiftColleaguesAndRelief(eventState, volunteerAccess, assignment);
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

            const hideNoRelief =
                shift.isBackup || hideColleagues ||
                    this.#hasSelfContinuation(assignment, assignments)
                    ? true
                    : undefined;

            const team = eventState.volunteers.getTeam(assignment.teamId);
            const pendingSwap = options.pendingSwaps?.get(assignment.id);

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

            const requiresOfferApproval = offerAction === 'direct-offer'
                ? Boolean(team?.shiftOfferApproval)
                : undefined;

            entries.push({
                activityId: scheduleProgram.getActivityIdForShift(shift.id),
                assignmentId: assignment.id,
                backupCancelState,
                categoryTone: shift.categoryTone,
                endMs: assignment.endMs,
                fullTime: this.#formatRange(
                    eventState.timeZone, assignment.startMs, assignment.endMs, true),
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
                teamName: team?.name,
                time: this.#formatRange(eventState.timeZone, assignment.startMs, assignment.endMs),
                title: shift.name,
                type: 'shift',
            });
        }

        return entries;
    }

    #collectFavouriteEntries(
        eventState: EventState,
        favouritedActivityIds: ReadonlySet<number>,
        nowMs: number,
        shiftEntries: readonly VolunteerShiftEntry[] = []): VolunteerScheduleEntry[]
    {
        const { scheduleProgram } = eventState;
        const entries: VolunteerScheduleEntry[] = [];
        const sortedShifts = shiftEntries.length > 0
            ? [ ...shiftEntries ].sort(
                (lhs, rhs) => lhs.startMs - rhs.startMs || lhs.endMs - rhs.endMs)
            : [];

        for (const activityId of favouritedActivityIds) {
            const activity = scheduleProgram.getActivity(activityId);
            if (!activity)
                continue;

            for (const slot of scheduleProgram.getTimeslotsForActivity(activityId)) {
                const { isPast, progress, state } = getTimeslotTiming(
                    slot.startMs, slot.endMs, nowMs);
                const locationLabel = formatProgramLocationLabel(scheduleProgram, slot.locationId);
                const clashingShift = sortedShifts.find(
                    shift => shift.startMs < slot.endMs && shift.endMs > slot.startMs);

                entries.push({
                    activityId: activity.id,
                    clash: clashingShift
                        ? { time: clashingShift.time, title: clashingShift.title }
                        : undefined,
                    endMs: slot.endMs,
                    isPast,
                    location: locationLabel || undefined,
                    progress,
                    startMs: slot.startMs,
                    state,
                    time: this.#formatRange(eventState.timeZone, slot.startMs, slot.endMs),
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

    #findNextVisibleShiftToday(
        eventState: EventState,
        volunteerAccess: VolunteerAccess,
        userId: number,
        nowMs: number,
        localCurrentDate: Temporal.PlainDate): string | undefined
    {
        for (const assignment of eventState.shifts.getAssignmentsForVolunteer(userId)) {
            if (assignment.startMs <= nowMs || !volunteerAccess.canSeeShift(assignment.id))
                continue;

            const { sameLogicalDay, time } = resolveTimeWithLogicalDay(
                assignment.startMs, localCurrentDate, eventState.timeZone);
            return sameLogicalDay ? formatDate(time, 'HH:mm') : undefined;
        }

        return undefined;
    }

    #findBackupUntil(
        eventState: EventState,
        volunteerAccess: VolunteerAccess,
        userId: number,
        initialEndMs: number): string
    {
        let extendedEndMs = initialEndMs;
        for (const assignment of eventState.shifts.getAssignmentsForVolunteer(userId)) {
            if (assignment.startMs > extendedEndMs)
                break;

            if (assignment.endMs <= extendedEndMs || !volunteerAccess.canSeeShift(assignment.id))
                continue;

            if (eventState.shifts.getShift(assignment.shiftId)?.isBackup)
                extendedEndMs = assignment.endMs;
        }

        return formatDate(toEventTime(extendedEndMs, eventState.timeZone), 'HH:mm');
    }

    #buildVolunteerSummary(
        eventState: EventState,
        volunteerAccess: VolunteerAccess,
        team: EventTeam,
        volunteerState: VolunteerStateAtTime,
        nowMs: number,
        localCurrentDate: Temporal.PlainDate): VolunteerSummary
    {
        const { volunteer } = volunteerState;
        const role = eventState.volunteers.getVolunteerRole(volunteer.id, team.id);

        let activeShift: string | undefined;
        let backupEndMs: number | undefined;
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
                if (backupEndMs === undefined || assignment.endMs > backupEndMs)
                    backupEndMs = assignment.endMs;
            }
        }

        const backupUntil = backupEndMs !== undefined
            ? this.#findBackupUntil(eventState, volunteerAccess, volunteer.id, backupEndMs)
            : undefined;

        let unavailableUntil: string | undefined;
        if (!activeShift && volunteerState.status === 'unavailable') {
            if (volunteerState.availableAgainAtMs === undefined) {
                unavailableUntil = 'indefinite';
            } else {
                const { sameLogicalDay, time: returnTime } = resolveTimeWithLogicalDay(
                    volunteerState.availableAgainAtMs, localCurrentDate, eventState.timeZone);
                unavailableUntil = sameLogicalDay
                    ? `at ${formatDate(returnTime, 'HH:mm')}`
                    : `${formatDate(returnTime, 'dddd')} at ${formatDate(returnTime, 'HH:mm')}`;
            }
        }

        const nextShiftAt = !activeShift && !unavailableUntil
            ? this.#findNextVisibleShiftToday(
                eventState, volunteerAccess, volunteer.id, nowMs, localCurrentDate)
            : undefined;

        return {
            activeShift,
            avatar: volunteer.avatar,
            backupUntil,
            id: volunteer.id,
            isBackup,
            leaderRole: role?.isLeader ? role.name : undefined,
            name: volunteer.name,
            nextShiftAt,
            unavailableUntil,
        };
    }
}
