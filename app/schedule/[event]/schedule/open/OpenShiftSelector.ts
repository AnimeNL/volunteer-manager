// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { EventShiftAssignment, EventState, EventTeam } from '@lib/event';
import type { ScheduleAccessContext } from '../../lib/access';
import { formatDate } from '@lib/Temporal';
import { formatShiftLocationLabel, formatTimeRange, getLogicalDate, groupEntriesByDay,
    toEventTime } from '../../lib/programTime';
import { readSetting } from '@lib/Settings';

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
 * Serializable open shift entry rendered on `/schedule/[event]/schedule/open`.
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
    teamName: string;
    time: string;
    title: string;
}

/**
 * Logical festival day grouping open shifts on `/schedule/[event]/schedule/open`.
 */
export interface OpenShiftsDay {
    dateKey: string;
    entries: OpenShiftEntry[];
    label: string;
}

/**
 * Reason why a team has zero eligible backup offer slots for the signed-in volunteer.
 */
export type BackupOfferEmptyReason = 'all-clash' | 'limit-reached' | 'well-covered';

/**
 * Single suggested 1-hour backup window for a volunteer to claim.
 */
export interface BackupOfferSlot {
    dayKey: string;
    dayLabel: string;
    noCover: boolean;
    periodLabel: string;
    startMs: number;
    timeLabel: string;
}

/**
 * Backup offer suggestions and cap state for one eligible team.
 */
interface BackupOfferTeamData {
    cappedDays: string[];
    emptyReason?: BackupOfferEmptyReason;
    slots: BackupOfferSlot[];
    teamColour: string;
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
    dayKey: string;
    dayLabel: string;
    noCover: boolean;
    periodLabel: string;
    startMs: number;
    timeLabel: string;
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
     * Returns the first shift assignment that overlaps `[openShift.startMs, openShift.endMs)`
     * using half-open intervals so adjacent back-to-back shifts do not clash.
     */
    static findClashingAssignment(
        openShift: { endMs: number; startMs: number },
        assignments: readonly EventShiftAssignment[]): EventShiftAssignment | undefined
    {
        return assignments.find(assignment =>
            openShift.startMs < assignment.endMs && openShift.endMs > assignment.startMs);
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
        const backupShifts = eventState.shifts.getShifts({ teamId })
            .filter(shift => shift.isBackup)
            .sort((lhs, rhs) => lhs.id - rhs.id);

        return backupShifts[0]?.id;
    }

    /**
     * Returns the number of future open shifts available for the signed-in volunteer's teams.
     */
    async countOpenShifts(): Promise<number> {
        const { currentTime, eventState, user } = this.#context;
        if (!eventState || !await readSetting('schedule-enable-open-shifts'))
            return 0;

        const teamIds = OpenShiftSelector.getEligibleTeamIds(eventState, user.id);
        if (!teamIds.size)
            return 0;

        return eventState.shifts.getOpenShifts({
            afterMs: currentTime.epochMilliseconds,
            teamIds,
        }).length;
    }

    /**
     * Loads future open shifts for the signed-in volunteer's teams, strictly ordered by start time
     * and grouped by logical festival day, annotated with any clashing shift on the volunteer's
     * schedule.
     */
    selectOpenShifts(): OpenShiftsDay[] {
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

        const timeZone = eventState.timeZone;
        const myAssignments = eventState.shifts.getAssignmentsForVolunteer(user.id);
        const entries: OpenShiftEntry[] = [];

        for (const openShift of openShifts) {
            const shift = eventState.shifts.getShift(openShift.shiftId);
            const team = eventState.volunteers.getTeam(openShift.teamId);
            if (!shift || !team)
                continue;

            const start = toEventTime(openShift.startMs, timeZone);
            const end = toEventTime(openShift.endMs, timeZone);

            const isOwnOffer = openShift.userId === user.id;
            const clashing = isOwnOffer
                ? undefined
                : OpenShiftSelector.findClashingAssignment(openShift, myAssignments);
            const clashingShift = clashing
                ? eventState.shifts.getShift(clashing.shiftId)
                : undefined;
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
                teamColour: shift.colour ?? team.colourDark,
                teamName: team.name,
                time: formatTimeRange(start, end),
                title: shift.name,
            });
        }

        return groupEntriesByDay(entries, timeZone).map(
            ({ dateKey, entries: dayEntries, label }) => ({
                dateKey,
                entries: dayEntries,
                label,
            }));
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

        const eligibleTeams = eventState.volunteers.getTeams()
            .filter(team =>
                eligibleTeamIds.has(team.id) &&
                OpenShiftSelector.resolveTeamBackupShiftId(eventState, team.id) !== undefined)
            .sort((lhs, rhs) => lhs.name.localeCompare(rhs.name));

        if (!eligibleTeams.length)
            return undefined;

        const volunteerAssignments = eventState.shifts.getAssignmentsForVolunteer(user.id);
        const backupCountsByDay = this.#countVolunteerBackupsByDay(eventState, user.id);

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

    #countVolunteerBackupsByDay(eventState: EventState, userId: number): Map<string, number> {
        const counts = new Map<string, number>();
        for (const assignment of eventState.shifts.getAssignmentsForVolunteer(userId)) {
            const shift = eventState.shifts.getShift(assignment.shiftId);
            if (!shift?.isBackup)
                continue;

            const dayKey = getLogicalDate(
                toEventTime(assignment.startMs, eventState.timeZone)).toString();
            counts.set(dayKey, (counts.get(dayKey) ?? 0) + 1);
        }
        return counts;
    }

    #collectTeamBackupAssignments(
        eventState: EventState, teamId: number): EventShiftAssignment[]
    {
        const assignments: EventShiftAssignment[] = [];
        for (const shift of eventState.shifts.getShifts({ teamId })) {
            if (shift.isBackup)
                assignments.push(...eventState.shifts.getAssignmentsForShift(shift.id));
        }
        return assignments;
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

        const firstStartMs = Math.max(
            eventStartMs,
            Math.ceil((nowMs + 1) / kBackupSlotDurationMs) * kBackupSlotDurationMs);

        const teamBackupAssignments = this.#collectTeamBackupAssignments(eventState, team.id);
        const cappedDaysSet = new Set<string>();
        const candidates: CandidateSlot[] = [];

        let sawUncappedHour = false;
        let sawUncappedUnderTarget = false;

        for (let startMs = firstStartMs;
            startMs + kBackupSlotDurationMs <= eventEndMs;
            startMs += kBackupSlotDurationMs)
        {
            const endMs = startMs + kBackupSlotDurationMs;
            const startTime = toEventTime(startMs, eventState.timeZone);
            if (OpenShiftSelector.isDuringBackupClosedHours(startTime))
                continue;

            const endTime = toEventTime(endMs, eventState.timeZone);
            const logicalDate = getLogicalDate(startTime);
            const dayKey = logicalDate.toString();
            const dayLabel = formatDate(logicalDate, 'dddd');
            const periodLabel = this.#formatTimeOfDayLabel(startTime.hour);

            if (dailyLimit > 0 && (backupCountsByDay.get(dayKey) ?? 0) >= dailyLimit) {
                cappedDaysSet.add(dayLabel);
                continue;
            }

            sawUncappedHour = true;

            const coverageCount = teamBackupAssignments.filter(
                assignment => assignment.startMs < endMs && assignment.endMs > startMs).length;

            if (coverageCount >= kBackupCoverageTarget)
                continue;

            sawUncappedUnderTarget = true;

            if (OpenShiftSelector.findClashingAssignment({ startMs, endMs }, volunteerAssignments))
                continue;

            candidates.push({
                coverageCount,
                dayKey,
                dayLabel,
                noCover: coverageCount === 0,
                periodLabel,
                startMs,
                timeLabel: `${formatDate(startTime, 'HH:mm')}–${formatDate(endTime, 'HH:mm')}`,
            });
        }

        candidates.sort((lhs, rhs) =>
            Number(rhs.noCover) - Number(lhs.noCover) ||
            lhs.coverageCount - rhs.coverageCount ||
            lhs.startMs - rhs.startMs);

        const slots: BackupOfferSlot[] = candidates.slice(0, kMaxSuggestedSlots).map(slot => ({
            dayKey: slot.dayKey,
            dayLabel: slot.dayLabel,
            noCover: slot.noCover,
            periodLabel: slot.periodLabel,
            startMs: slot.startMs,
            timeLabel: slot.timeLabel,
        }));

        let emptyReason: BackupOfferEmptyReason | undefined;
        if (!slots.length) {
            if (!sawUncappedHour && cappedDaysSet.size > 0)
                emptyReason = 'limit-reached';
            else if (sawUncappedUnderTarget)
                emptyReason = 'all-clash';
            else
                emptyReason = 'well-covered';
        }

        return {
            cappedDays: [ ...cappedDaysSet ],
            emptyReason,
            slots,
            teamColour: team.colourLight,
            teamId: team.id,
            teamName: team.name,
        };
    }
}
