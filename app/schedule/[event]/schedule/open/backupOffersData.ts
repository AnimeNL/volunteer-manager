// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShiftAssignment, EventState, EventTeam } from '@lib/event';
import type { ScheduleAccessContext } from '../../lib/access';
import { findClashingAssignment, getEligibleTeamIds } from './openShiftsData';
import { formatDate } from '@lib/Temporal';
import { getLogicalDate, toEventTime } from '../../lib/programTime';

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
export const kBackupOfferClosedStartHour = 2;

/**
 * Local wall-clock hour (exclusive) at which the venue reopens for backup offer suggestions.
 */
export const kBackupOfferClosedEndHour = 8;

/**
 * Returns whether `time` falls within the overnight closed window (`02:00`–`08:00` local time).
 */
export function isDuringBackupClosedHours(time: Temporal.ZonedDateTime): boolean {
    return time.hour >= kBackupOfferClosedStartHour && time.hour < kBackupOfferClosedEndHour;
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
export interface BackupOfferTeamData {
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
 * Returns a human-readable time-of-day label for `hour` in local event time, matching the
 * portal’s 04:00 logical day rollover (`00:00`–`03:59` is Night).
 */
function formatTimeOfDayLabel(hour: number): string {
    if (hour < 4)
        return 'Night';
    if (hour < 12)
        return 'Morning';
    if (hour < 18)
        return 'Afternoon';
    return 'Evening';
}

/**
 * Resolves the primary backup shift ID for `teamId`, or `undefined` when the team has no backup
 * shift configured.
 */
export function resolveTeamBackupShiftId(
    eventState: EventState,
    teamId: number): number | undefined
{
    const backupShifts = eventState.shifts.getShifts({ teamId })
        .filter(shift => shift.isBackup)
        .sort((lhs, rhs) => lhs.id - rhs.id);

    return backupShifts[0]?.id;
}

/**
 * Counts how many backup shift assignments the volunteer already holds per logical festival day.
 */
function countVolunteerBackupsByDay(
    eventState: EventState,
    userId: number): Map<string, number>
{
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

/**
 * Collects all non-deleted backup shift assignments for `teamId`.
 */
function collectTeamBackupAssignments(
    eventState: EventState,
    teamId: number): EventShiftAssignment[]
{
    const assignments: EventShiftAssignment[] = [];
    for (const shift of eventState.shifts.getShifts({ teamId })) {
        if (!shift.isBackup)
            continue;
        assignments.push(...eventState.shifts.getAssignmentsForShift(shift.id));
    }
    return assignments;
}

/**
 * Builds up to `kMaxSuggestedSlots` 1-hour backup suggestions for a single `team`.
 */
function selectTeamBackupOffers(
    context: ScheduleAccessContext,
    team: EventTeam,
    volunteerAssignments: readonly EventShiftAssignment[],
    backupCountsByDay: ReadonlyMap<string, number>,
    dailyLimit: number): BackupOfferTeamData
{
    const eventState = context.eventState!;
    const nowMs = context.currentTime.epochMilliseconds;
    const eventStartMs = context.event.startTime.epochMilliseconds;
    const eventEndMs = context.event.endTime.epochMilliseconds;

    const firstStartMs = Math.max(
        eventStartMs,
        Math.ceil((nowMs + 1) / kBackupSlotDurationMs) * kBackupSlotDurationMs);

    const teamBackupAssignments = collectTeamBackupAssignments(eventState, team.id);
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
        if (isDuringBackupClosedHours(startTime))
            continue;

        const endTime = toEventTime(endMs, eventState.timeZone);
        const logicalDate = getLogicalDate(startTime);
        const dayKey = logicalDate.toString();
        const dayLabel = formatDate(logicalDate, 'dddd');
        const periodLabel = formatTimeOfDayLabel(startTime.hour);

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

        if (findClashingAssignment({ startMs, endMs }, volunteerAssignments))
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

/**
 * Computes smart 1-hour backup offer suggestions for every eligible team the signed-in volunteer
 * belongs to. Returns `undefined` when the volunteer has no scheduling teams with a backup shift.
 */
export function getBackupOffersData(
    context: ScheduleAccessContext,
    options: { dailyLimit: number }): BackupOffersData | undefined
{
    const { eventState, user } = context;
    if (!eventState)
        return undefined;

    const eligibleTeamIds = getEligibleTeamIds(eventState, user.id);
    if (!eligibleTeamIds.size)
        return undefined;

    const eligibleTeams = eventState.volunteers.getTeams()
        .filter(team =>
            eligibleTeamIds.has(team.id) &&
            resolveTeamBackupShiftId(eventState, team.id) !== undefined)
        .sort((lhs, rhs) => lhs.name.localeCompare(rhs.name));

    if (!eligibleTeams.length)
        return undefined;

    const volunteerAssignments = eventState.shifts.getAssignmentsForVolunteer(user.id);
    const backupCountsByDay = countVolunteerBackupsByDay(eventState, user.id);

    const teams = eligibleTeams.map(team =>
        selectTeamBackupOffers(
            context, team, volunteerAssignments, backupCountsByDay, options.dailyLimit));

    return {
        dailyLimit: options.dailyLimit,
        teams,
    };
}
