// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { EventShift, EventShiftAssignment, EventState, EventTeam } from '@lib/event';
import type { ScheduleAccessContext } from '../../lib/access';
import { formatDate } from '@lib/Temporal';
import { formatShiftLocationLabel, formatTimeRange, getLogicalDate, groupEntriesByDay,
    toEventTime } from '../../lib/programTime';

export const kBackupSlotDurationMs = 60 * 60 * 1000;

const kMaxSuggestedSlots = 6;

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

interface BackupOfferSlot {
    noCover: boolean;
    startMs: number;
    timeLabel: string;
}

interface BackupOfferDayGroup {
    dayKey: string;
    dayLabel: string;
    slots: BackupOfferSlot[];
}

interface BackupOfferTeamData {
    cappedDays: string[];
    dayGroups: BackupOfferDayGroup[];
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
    deficit: number;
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

type OpenShiftContext = Pick<
    ScheduleAccessContext, 'currentTime' | 'event' | 'eventState' | 'user'>;

/**
 * Selects open shifts and smart 1-hour backup offer suggestions for the signed-in volunteer.
 */
export class OpenShiftSelector {
    readonly #context: OpenShiftContext;

    constructor(context: OpenShiftContext) {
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
     * Returns whether `teamId` has at least one backup shift with configured demand windows.
     */
    static hasConfiguredBackupDemand(eventState: EventState, teamId: number): boolean {
        return eventState.shifts.getShifts({ teamId }).some(
            shift => shift.isBackup && shift.demand.length > 0);
    }

    /**
     * Returns the total number of backup volunteers demanded for `teamId` during the 1-hour
     * window starting at `startMs`. Within each backup shift, overlapping demand entries take the
     * maximum requested headcount; across multiple backup shifts, those maxima are summed.
     */
    static getBackupDemandAtHour(
        eventState: EventState, teamId: number, startMs: number): number
    {
        const endMs = startMs + kBackupSlotDurationMs;
        let total = 0;

        for (const shift of eventState.shifts.getShifts({ teamId })) {
            if (!shift.isBackup || !shift.demand.length)
                continue;

            let shiftMax = 0;
            for (const entry of shift.demand) {
                if (entry.startMs < endMs && entry.endMs > startMs && entry.volunteers > shiftMax)
                    shiftMax = entry.volunteers;
            }
            total += shiftMax;
        }

        return total;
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

        for (const openShift of openShifts) {
            const shift = eventState.shifts.getShift(openShift.shiftId);
            const team = eventState.volunteers.getTeam(openShift.teamId);
            if (!shift || !team)
                continue;

            const isOwnOffer = openShift.userId === user.id;
            const clashing = !isOwnOffer
                ? myAssignments.find(candidate =>
                    candidate.startMs < openShift.endMs && candidate.endMs > openShift.startMs)
                : undefined;
            const clashingShift = clashing
                ? eventState.shifts.getShift(clashing.shiftId)
                : undefined;

            results.push({
                clashing: clashingShift ? clashing : undefined,
                clashingShift,
                isOwnOffer,
                openShift,
                shift,
                team,
            });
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
            OpenShiftSelector.resolveTeamBackupShiftId(eventState, team.id) !== undefined &&
            OpenShiftSelector.hasConfiguredBackupDemand(eventState, team.id));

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
                    dayLabel: formatDate(slot.logicalDate, 'dddd, D MMMM'),
                    slots: [],
                };
                groups.set(dayKey, group);
            }

            const endTime = toEventTime(slot.startMs + kBackupSlotDurationMs, timeZone);
            group.slots.push({
                noCover: slot.coverageCount === 0,
                startMs: slot.startMs,
                timeLabel: `${formatDate(slot.startTime, 'HH:mm')}–${formatDate(endTime, 'HH:mm')}`,
            });
        }

        return [ ...groups.values() ];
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

        let sawUncappedHour = false;
        let sawUncappedUnderTarget = false;

        for (let idx = 0; idx < slotCount; idx++) {
            const startMs = firstStartMs + idx * kBackupSlotDurationMs;
            const endMs = startMs + kBackupSlotDurationMs;
            const demanded = OpenShiftSelector.getBackupDemandAtHour(eventState, team.id, startMs);
            if (demanded <= 0)
                continue;

            const startTime = toEventTime(startMs, eventState.timeZone);
            const logicalDate = getLogicalDate(startTime);
            const dayKey = logicalDate.toString();

            if (dailyLimit > 0 && (backupCountsByDay.get(dayKey) ?? 0) >= dailyLimit) {
                if (!cappedDays.has(dayKey))
                    cappedDays.set(dayKey, formatDate(logicalDate, 'dddd'));
                continue;
            }

            sawUncappedHour = true;

            const coverageCount = coverage![idx];
            if (coverageCount >= demanded)
                continue;

            if (openBackupShifts.some(open => open.startMs < endMs && open.endMs > startMs))
                continue;

            sawUncappedUnderTarget = true;

            if (volunteerAssignments.some(
                assignment => assignment.startMs < endMs && assignment.endMs > startMs))
            {
                continue;
            }

            candidates.push({
                coverageCount,
                deficit: demanded - coverageCount,
                logicalDate,
                startMs,
                startTime,
            });
        }

        candidates.sort((lhs, rhs) =>
            Number(lhs.coverageCount > 0) - Number(rhs.coverageCount > 0) ||
            rhs.deficit - lhs.deficit ||
            lhs.startMs - rhs.startMs);

        const topCandidates = candidates
            .slice(0, kMaxSuggestedSlots)
            .sort((lhs, rhs) => lhs.startMs - rhs.startMs);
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
            emptyReason,
            teamColour: team.colourLight,
            teamColourDark: team.colourDark,
            teamId: team.id,
            teamName: team.name,
        };
    }
}
