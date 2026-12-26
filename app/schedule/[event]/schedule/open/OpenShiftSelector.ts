// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { EventShift, EventShiftAssignment, EventState, EventTeam } from '@lib/event';
import type { ScheduleAccessContext } from '../../lib/access';
import { formatDate } from '@lib/Temporal';
import { formatShiftLocationLabel, formatTimeRange, getLogicalDate, groupEntriesByDay,
    toEventTime } from '../../lib/programTime';

/**
 * Maximum number of volunteers on backup in a 1-hour slot before it is considered well-covered.
 */
export const kBackupCoverageTarget = 3;

/**
 * Maximum number of suggested 1-hour backup slots returned per team.
 */
const kMaxSuggestedSlots = 6;

/**
 * Duration of each self-assigned backup window, in milliseconds (1 hour).
 */
export const kBackupSlotDurationMs = 60 * 60 * 1000;

/**
 * Local wall-clock hour (inclusive) at which the venue closes for backup offer suggestions.
 */
const kBackupOfferClosedStartHour = 2;

/**
 * Local wall-clock hour (exclusive) at which the venue reopens for backup offer suggestions.
 */
const kBackupOfferClosedEndHour = 8;

/**
 * Serialisable open shift entry rendered on `/schedule/[event]/schedule/open`.
 */
interface OpenShiftEntry {
    clash?: {
        time: string;
        title: string;
    };
    endMs: number;
    fullTime: string;
    id: number;
    isOwnOffer: boolean;
    isPast: boolean;
    location?: string;
    startMs: number;
    teamColour: string;
    teamColourDark: string;
    teamName: string;
    time: string;
    title: string;
}

/**
 * Reason why a team has zero eligible backup offer slots for the signed-in volunteer.
 */
export type BackupOfferEmptyReason = 'all-clash' | 'limit-reached' | 'well-covered';

/**
 * Single suggested 1-hour backup window for a volunteer to claim.
 */
interface BackupOfferSlot {
    noCover: boolean;
    periodLabel: string;
    startMs: number;
    timeLabel: string;
}

/**
 * Logical festival day grouping suggested backup offer slots for a team.
 */
interface BackupOfferDayGroup {
    dayKey: string;
    dayLabel: string;
    slots: BackupOfferSlot[];
}

/**
 * Backup offer suggestions and cap state for one eligible team.
 */
interface BackupOfferTeamData {
    cappedDays: string[];
    dayGroups: BackupOfferDayGroup[];
    defaultStartMs?: number;
    emptyReason?: BackupOfferEmptyReason;
    teamColour: string;
    teamColourDark: string;
    teamId: number;
    teamName: string;
}

/**
 * Complete backup offer payload for the Open Shifts page header dialog.
 */
export interface BackupOffersData {
    dailyLimit: number;
    teams: BackupOfferTeamData[];
}

interface CandidateSlot {
    coverageCount: number;
    logicalDate: Temporal.PlainDate;
    startMs: number;
    startTime: Temporal.ZonedDateTime;
}

interface OpenShiftWithClash {
    clashing?: EventShiftAssignment;
    clashingShift?: EventShift;
    isOwnOffer: boolean;
    openShift: ReturnType<EventState['shifts']['getOpenShifts']>[number];
    shift: EventShift;
    team: EventTeam;
}

/**
 * Selects open shifts and smart 1-hour backup offer suggestions for the signed-in volunteer.
 */
export class OpenShiftSelector {
    readonly #context: ScheduleAccessContext;

    constructor(context: ScheduleAccessContext) {
        this.#context = context;
    }

    /**
     * Returns the set of team IDs the volunteer belongs to where scheduling is enabled.
     */
    static getEligibleTeamIds(eventState: EventState, userId: number): Set<number> {
        const volunteer = eventState.volunteers.getVolunteer(userId);
        if (!volunteer)
            return new Set();

        const eligibleTeamIds = new Set<number>();
        for (const participation of volunteer.participations) {
            const team = eventState.volunteers.getTeam(participation.teamId);
            if (team?.enableScheduling)
                eligibleTeamIds.add(team.id);
        }

        return eligibleTeamIds;
    }

    /**
     * Returns whether `time` falls within the overnight closed window (`02:00`–`08:00` local time).
     */
    static isDuringBackupClosedHours(time: Temporal.ZonedDateTime): boolean {
        return time.hour >= kBackupOfferClosedStartHour && time.hour < kBackupOfferClosedEndHour;
    }

    /**
     * Resolves the primary backup shift ID for `teamId`, or `undefined` when the team has no
     * backup shift configured.
     */
    static resolveTeamBackupShiftId(eventState: EventState, teamId: number): number | undefined {
        let minId: number | undefined;
        for (const shift of eventState.shifts.getShifts({ teamId })) {
            if (shift.isBackup && (minId === undefined || shift.id < minId))
                minId = shift.id;
        }
        return minId;
    }

    /**
     * Returns the number of future open shifts the signed-in volunteer can claim (excluding their
     * own offers and shifts overlapping their current schedule). Callers must check the
     * `schedule-enable-open-shifts` setting before displaying the count.
     */
    countOpenShifts(): number {
        let count = 0;
        for (const entry of this.#collectOpenShiftsWithClash()) {
            if (!entry.isOwnOffer && !entry.clashing)
                count++;
        }
        return count;
    }

    /**
     * Loads future open shifts for the signed-in volunteer's teams, strictly ordered by start time
     * and grouped by logical festival day, annotated with any clashing shift on the volunteer's
     * schedule.
     */
    selectOpenShifts() {
        const eventState = this.#context.eventState;
        if (!eventState)
            return [];

        const timeZone = eventState.timeZone;
        const entries: OpenShiftEntry[] = [];

        for (const item of this.#collectOpenShiftsWithClash()) {
            const { clashing, clashingShift, isOwnOffer, openShift, shift, team } = item;
            const start = toEventTime(openShift.startMs, timeZone);
            const end = toEventTime(openShift.endMs, timeZone);

            const clash = clashing && clashingShift
                ? {
                    time: formatTimeRange(
                        toEventTime(clashing.startMs, timeZone),
                        toEventTime(clashing.endMs, timeZone)),
                    title: clashingShift.name,
                }
                : undefined;

            entries.push({
                clash,
                endMs: openShift.endMs,
                fullTime: formatTimeRange(start, end, { includeDay: true }),
                id: openShift.id,
                isOwnOffer,
                isPast: false,
                location: formatShiftLocationLabel(eventState, shift),
                startMs: openShift.startMs,
                teamColour: shift.colour ?? team.colourLight,
                teamColourDark: shift.colour ?? team.colourDark,
                teamName: team.name,
                time: formatTimeRange(start, end),
                title: shift.name,
            });
        }

        return groupEntriesByDay(entries, timeZone);
    }

    #collectOpenShiftsWithClash(): OpenShiftWithClash[] {
        const { currentTime, eventState, user } = this.#context;
        if (!eventState)
            return [];

        const teamIds = OpenShiftSelector.getEligibleTeamIds(eventState, user.id);
        if (!teamIds.size)
            return [];

        const openShifts = eventState.shifts.getOpenShifts({
            afterMs: currentTime.epochMilliseconds,
            teamIds,
        });
        if (!openShifts.length)
            return [];

        const myAssignments = eventState.shifts.getAssignmentsForVolunteer(user.id);
        const results: OpenShiftWithClash[] = [];
        let assignmentCursor = 0;

        for (const openShift of openShifts) {
            const shift = eventState.shifts.getShift(openShift.shiftId);
            const team = eventState.volunteers.getTeam(openShift.teamId);
            if (!shift || !team)
                continue;

            const isOwnOffer = openShift.userId === user.id;
            let clashing: EventShiftAssignment | undefined;
            let clashingShift: EventShift | undefined;
            if (!isOwnOffer) {
                while (assignmentCursor < myAssignments.length &&
                    myAssignments[assignmentCursor].endMs <= openShift.startMs)
                {
                    assignmentCursor++;
                }
                if (assignmentCursor < myAssignments.length &&
                    myAssignments[assignmentCursor].startMs < openShift.endMs)
                {
                    const candidate = myAssignments[assignmentCursor];
                    const candidateShift = eventState.shifts.getShift(candidate.shiftId);
                    if (candidateShift) {
                        clashing = candidate;
                        clashingShift = candidateShift;
                    }
                }
            }

            results.push({ clashing, clashingShift, isOwnOffer, openShift, shift, team });
        }

        return results;
    }

    /**
     * Computes smart 1-hour backup offer suggestions for every eligible team the signed-in
     * volunteer belongs to. Returns `undefined` when the volunteer has no scheduling teams with a
     * backup shift.
     */
    selectBackupOffers(options: { dailyLimit: number }): BackupOffersData | undefined {
        const { eventState, user } = this.#context;
        if (!eventState)
            return undefined;

        const eligibleTeamIds = OpenShiftSelector.getEligibleTeamIds(eventState, user.id);
        if (!eligibleTeamIds.size)
            return undefined;

        const eligibleTeams = eventState.volunteers.getTeams().filter(team =>
            eligibleTeamIds.has(team.id) &&
            OpenShiftSelector.resolveTeamBackupShiftId(eventState, team.id) !== undefined);

        if (!eligibleTeams.length)
            return undefined;

        const volunteerAssignments = eventState.shifts.getAssignmentsForVolunteer(user.id);
        const backupCountsByDay = this.#countVolunteerBackupsByDay(
            eventState, volunteerAssignments);

        return {
            dailyLimit: options.dailyLimit,
            teams: eligibleTeams.map(team =>
                this.#selectTeamBackupOffers(
                    team, volunteerAssignments, backupCountsByDay, options.dailyLimit)),
        };
    }

    #formatTimeOfDayLabel(hour: number): string {
        if (hour < 4)
            return 'Night';
        if (hour < 12)
            return 'Morning';
        if (hour < 18)
            return 'Afternoon';
        return 'Evening';
    }

    #countVolunteerBackupsByDay(
        eventState: EventState,
        assignments: readonly EventShiftAssignment[]): Map<string, number>
    {
        const counts = new Map<string, number>();
        for (const assignment of assignments) {
            const shift = eventState.shifts.getShift(assignment.shiftId);
            if (!shift?.isBackup)
                continue;

            const dayKey = getLogicalDate(
                toEventTime(assignment.startMs, eventState.timeZone)).toString();
            counts.set(dayKey, (counts.get(dayKey) ?? 0) + 1);
        }
        return counts;
    }

    #buildHourlyCoverage(
        eventState: EventState,
        teamId: number,
        firstStartMs: number,
        slotCount: number): Uint16Array
    {
        const coverage = new Uint16Array(slotCount);
        const rangeEndMs = firstStartMs + slotCount * kBackupSlotDurationMs;

        for (const shift of eventState.shifts.getShifts({ teamId })) {
            if (!shift.isBackup)
                continue;

            for (const assignment of eventState.shifts.getAssignmentsForShift(shift.id)) {
                if (assignment.endMs <= assignment.startMs ||
                    assignment.endMs <= firstStartMs ||
                    assignment.startMs >= rangeEndMs)
                {
                    continue;
                }

                const startIdx = Math.max(
                    0, Math.floor((assignment.startMs - firstStartMs) / kBackupSlotDurationMs));
                const endIdx = Math.min(
                    slotCount,
                    Math.ceil((assignment.endMs - firstStartMs) / kBackupSlotDurationMs));
                for (let idx = startIdx; idx < endIdx; idx++)
                    coverage[idx]++;
            }
        }

        return coverage;
    }

    #groupTopSlotsByDay(
        topCandidates: readonly CandidateSlot[],
        timeZone: string): BackupOfferDayGroup[]
    {
        const groups = new Map<string, BackupOfferDayGroup>();
        for (const slot of topCandidates) {
            const dayKey = slot.logicalDate.toString();
            let group = groups.get(dayKey);
            if (!group) {
                group = {
                    dayKey,
                    dayLabel: formatDate(slot.logicalDate, 'dddd'),
                    slots: [],
                };
                groups.set(dayKey, group);
            }

            const endTime = toEventTime(slot.startMs + kBackupSlotDurationMs, timeZone);
            group.slots.push({
                noCover: slot.coverageCount === 0,
                periodLabel: this.#formatTimeOfDayLabel(slot.startTime.hour),
                startMs: slot.startMs,
                timeLabel: `${formatDate(slot.startTime, 'HH:mm')}–${formatDate(endTime, 'HH:mm')}`,
            });
        }

        const sortedGroups = [ ...groups.values() ].sort(
            (lhs, rhs) => lhs.dayKey.localeCompare(rhs.dayKey));
        for (const group of sortedGroups)
            group.slots.sort((lhs, rhs) => lhs.startMs - rhs.startMs);

        return sortedGroups;
    }

    #selectTeamBackupOffers(
        team: EventTeam,
        volunteerAssignments: readonly EventShiftAssignment[],
        backupCountsByDay: ReadonlyMap<string, number>,
        dailyLimit: number): BackupOfferTeamData
    {
        const eventState = this.#context.eventState!;
        const nowMs = this.#context.currentTime.epochMilliseconds;
        const eventStartMs = this.#context.event.startTime.epochMilliseconds;
        const eventEndMs = this.#context.event.endTime.epochMilliseconds;

        const firstStartMs =
            Math.ceil(Math.max(eventStartMs, nowMs + 1) / kBackupSlotDurationMs) *
            kBackupSlotDurationMs;
        const slotCount = Math.max(
            0, Math.floor((eventEndMs - firstStartMs) / kBackupSlotDurationMs));

        const coverage = slotCount > 0
            ? this.#buildHourlyCoverage(eventState, team.id, firstStartMs, slotCount)
            : undefined;
        const openBackupShifts = eventState.shifts.getOpenShifts({
            afterMs: nowMs,
            teamIds: new Set([ team.id ]),
        }).filter(openShift =>
            openShift.userId !== this.#context.user.id &&
            eventState.shifts.getShift(openShift.shiftId)?.isBackup);
        const cappedDays = new Map<string, string>();
        const candidates: CandidateSlot[] = [];

        let assignmentCursor = 0;
        let sawUncappedHour = false;
        let sawUncappedUnderTarget = false;

        for (let idx = 0; idx < slotCount; idx++) {
            const startMs = firstStartMs + idx * kBackupSlotDurationMs;
            const endMs = startMs + kBackupSlotDurationMs;
            const startTime = toEventTime(startMs, eventState.timeZone);
            if (OpenShiftSelector.isDuringBackupClosedHours(startTime))
                continue;

            const logicalDate = getLogicalDate(startTime);
            const dayKey = logicalDate.toString();

            if (dailyLimit > 0 && (backupCountsByDay.get(dayKey) ?? 0) >= dailyLimit) {
                if (!cappedDays.has(dayKey))
                    cappedDays.set(dayKey, formatDate(logicalDate, 'dddd'));
                continue;
            }

            sawUncappedHour = true;

            const coverageCount = coverage![idx];
            if (coverageCount >= kBackupCoverageTarget)
                continue;

            if (openBackupShifts.some(open => open.startMs < endMs && open.endMs > startMs))
                continue;

            sawUncappedUnderTarget = true;

            while (assignmentCursor < volunteerAssignments.length &&
                volunteerAssignments[assignmentCursor].endMs <= startMs)
            {
                assignmentCursor++;
            }
            if (assignmentCursor < volunteerAssignments.length &&
                volunteerAssignments[assignmentCursor].startMs < endMs)
            {
                continue;
            }

            candidates.push({ coverageCount, logicalDate, startMs, startTime });
        }

        candidates.sort((lhs, rhs) =>
            lhs.coverageCount - rhs.coverageCount || lhs.startMs - rhs.startMs);

        const topCandidates = candidates.slice(0, kMaxSuggestedSlots);
        const dayGroups = this.#groupTopSlotsByDay(topCandidates, eventState.timeZone);

        let emptyReason: BackupOfferEmptyReason | undefined;
        if (!topCandidates.length) {
            if (!sawUncappedHour && cappedDays.size > 0)
                emptyReason = 'limit-reached';
            else if (sawUncappedUnderTarget)
                emptyReason = 'all-clash';
            else
                emptyReason = 'well-covered';
        }

        return {
            cappedDays: [ ...cappedDays.values() ],
            dayGroups,
            defaultStartMs: topCandidates[0]?.startMs,
            emptyReason,
            teamColour: team.colourLight,
            teamColourDark: team.colourDark,
            teamId: team.id,
            teamName: team.name,
        };
    }
}
