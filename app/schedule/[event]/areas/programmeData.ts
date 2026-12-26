// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventTimeslot, ScheduleProgram } from '@lib/event';
import { formatDate } from '@lib/Temporal';
import { formatProgramLocationLabel, getLogicalDate, getTimeslotTiming,
    toEventTime } from '../lib/programTime';

const kDefaultOngoingThresholdMinutes = 180;
const kMinutesToMs = 60 * 1000;
const kLookaheadTriggerMs = 60 * kMinutesToMs;
const kLookaheadWindowMs = 15 * kMinutesToMs;

/** Identifier for one of the four chronological time blocks within a festival day. */
export type ProgrammeTimeBlockId = 'afternoon' | 'evening' | 'late-night' | 'morning';

type ProgrammeBlockSelection = ProgrammeTimeBlockId | 'now';

interface TimeBlockDefinition {
    endHour: number;
    endTime: string;
    id: ProgrammeTimeBlockId;
    label: string;
    startHour: number;
    startTime: string;
    wrapsDay?: true;
}

/** Ordered metadata and wall-clock boundaries for the four blocks in a logical festival day. */
export const kTimeBlocks: readonly TimeBlockDefinition[] = [
    { id: 'morning', label: 'Morning', startHour: 4, endHour: 13, startTime: '04:00',
        endTime: '13:00' },
    { id: 'afternoon', label: 'Afternoon', startHour: 13, endHour: 17, startTime: '13:00',
        endTime: '17:00' },
    { id: 'evening', label: 'Evening', startHour: 17, endHour: 21, startTime: '17:00',
        endTime: '21:00' },
    { id: 'late-night', label: 'Late night', startHour: 21, endHour: 4, startTime: '21:00',
        endTime: '04:00', wrapsDay: true },
];

/** Single chronological programme session rendered in the Programme view. */
export interface ProgrammeSession {
    activityId: number;
    adultsOnly: boolean;
    endMs: number;
    endTime: string;
    favourited: boolean;
    hidden: boolean;
    locationLabel: string;
    ongoing?: boolean;
    progress?: number;
    startMs: number;
    startTime: string;
    state: 'active' | 'default' | 'past';
    ticketed: boolean;
    timeslotId: number;
    title: string;
}

interface ProgrammeTimeBlock {
    count: number;
    id: ProgrammeTimeBlockId;
    label: string;
    ongoing: ProgrammeSession[];
    sessions: ProgrammeSession[];
}

interface ProgrammeNowBlock {
    blockId: ProgrammeTimeBlockId;
    count: number;
    lookahead: ProgrammeSession[];
    lookaheadBlockLabel?: string;
    lookaheadStartTime?: string;
    ongoing: ProgrammeSession[];
    sessions: ProgrammeSession[];
}

/** Logical festival day containing ongoing spaces and non-empty chronological time blocks. */
export interface ProgrammeDay {
    blocks: ProgrammeTimeBlock[];
    dateKey: string;
    fullLabel: string;
    label: string;
    now?: ProgrammeNowBlock;
    ongoing: ProgrammeSession[];
}

/** Serialisable programme view payload passed to the `/areas` Programme client view. */
export interface ProgrammeViewData {
    days: ProgrammeDay[];
    defaultBlockId?: ProgrammeBlockSelection;
    defaultDayKey?: string;
}

interface ProgrammeScheduleOptions {
    favouritedActivityIds?: ReadonlySet<number>;
    ongoingThresholdMinutes?: number;
    ticketedActivityIds?: ReadonlySet<number>;
}

interface DayAccumulator {
    blockMap: Map<ProgrammeTimeBlockId, ProgrammeSession[]>;
    dateKey: string;
    fullLabel: string;
    label: string;
    logicalDate: Temporal.PlainDate;
    ongoing: ProgrammeSession[];
}

/** Resolves the configured ongoing-event duration threshold (minutes) into milliseconds. */
export function resolveOngoingThresholdMs(ongoingThresholdMinutes?: number): number {
    const minutes = ongoingThresholdMinutes && ongoingThresholdMinutes > 0
        ? ongoingThresholdMinutes
        : kDefaultOngoingThresholdMinutes;
    return minutes * kMinutesToMs;
}

/** Returns whether a timeslot qualifies as ongoing (long-running or single-activity room). */
export function isOngoingTimeslot(
    program: ScheduleProgram,
    slot: EventTimeslot,
    thresholdMs: number,
): boolean {
    return slot.endMs - slot.startMs >= thresholdMs ||
        program.getSingleActivityForLocation(slot.locationId) !== undefined;
}

/** Chronological comparator ordering sessions by start, end, then title. */
export function compareSessions(lhs: ProgrammeSession, rhs: ProgrammeSession): number {
    return lhs.startMs - rhs.startMs ||
        lhs.endMs - rhs.endMs ||
        lhs.title.localeCompare(rhs.title);
}

/**
 * Classifies `program` (`programOnly` non-synthetic timeslots) into logical festival days,
 * ongoing/all-day spaces, and non-empty chronological time blocks with smart initial defaults.
 */
export class ProgrammeSchedule {
    readonly #favouritedActivityIds: ReadonlySet<number>;
    readonly #nowMs: number;
    readonly #ongoingThresholdMs: number;
    readonly #program: ScheduleProgram;
    readonly #ticketedActivityIds: ReadonlySet<number>;
    readonly #timeZone: string;

    constructor(
        program: ScheduleProgram,
        timeZone: string,
        nowMs: number,
        options: ProgrammeScheduleOptions = {},
    ) {
        this.#favouritedActivityIds = options.favouritedActivityIds ?? new Set();
        this.#nowMs = nowMs;
        this.#ongoingThresholdMs = resolveOngoingThresholdMs(options.ongoingThresholdMinutes);
        this.#program = program;
        this.#ticketedActivityIds = options.ticketedActivityIds ?? new Set();
        this.#timeZone = timeZone;
    }

    /** Maps a local wall-clock hour (`0..23`) to its block within a 04:00 logical festival day. */
    static getTimeBlockForHour(hour: number): ProgrammeTimeBlockId {
        return kTimeBlocks.find(block =>
            !block.wrapsDay && hour >= block.startHour && hour < block.endHour)?.id ?? 'late-night';
    }

    /** Builds the day-grouped, block-bucketed programme view model and smart initial defaults. */
    build(): ProgrammeViewData {
        const dayMap = new Map<string, DayAccumulator>();
        const allOngoing: ProgrammeSession[] = [];
        const lookaheadSessions: ProgrammeSession[] = [];
        const currentTime = toEventTime(this.#nowMs, this.#timeZone);
        const currentLogicalDate = getLogicalDate(currentTime);
        const currentLogicalKey = currentLogicalDate.toString();
        const currentBlockId = ProgrammeSchedule.getTimeBlockForHour(currentTime.hour);
        const currentBlockIndex = kTimeBlocks.findIndex(block => block.id === currentBlockId);
        const currentBlockDef = kTimeBlocks[currentBlockIndex];
        const nextBlockDef = kTimeBlocks[(currentBlockIndex + 1) % kTimeBlocks.length];
        const nextBoundaryDate = currentBlockDef.wrapsDay
            ? currentLogicalDate.add({ days: 1 })
            : currentLogicalDate;
        const nextBoundaryStartMs = nextBoundaryDate
            .toZonedDateTime({ plainTime: nextBlockDef.startTime, timeZone: this.#timeZone })
            .epochMilliseconds;
        const includeLookahead = nextBoundaryStartMs > this.#nowMs &&
            nextBoundaryStartMs - this.#nowMs <= kLookaheadTriggerMs;

        const getOrCreateDay = (
            dateKey: string,
            logicalDate: Temporal.PlainDate): DayAccumulator =>
        {
            let day = dayMap.get(dateKey);
            if (!day) {
                day = {
                    blockMap: new Map(),
                    dateKey,
                    fullLabel: formatDate(logicalDate, 'dddd'),
                    label: formatDate(logicalDate, 'ddd'),
                    logicalDate,
                    ongoing: [],
                };
                dayMap.set(dateKey, day);
            }
            return day;
        };

        for (const activity of this.#program.getActivities()) {
            if (this.#program.isSyntheticActivity(activity.id))
                continue;

            for (const slot of this.#program.getTimeslotsForActivity(activity.id)) {
                const start = toEventTime(slot.startMs, this.#timeZone);
                const end = toEventTime(slot.endMs, this.#timeZone);
                const logicalDate = getLogicalDate(start);
                const dateKey = logicalDate.toString();
                const day = getOrCreateDay(dateKey, logicalDate);
                const ongoing = isOngoingTimeslot(this.#program, slot, this.#ongoingThresholdMs);
                const timing = getTimeslotTiming(slot.startMs, slot.endMs, this.#nowMs);
                const session: ProgrammeSession = {
                    activityId: activity.id,
                    adultsOnly: Boolean(activity.adultsOnly),
                    endMs: slot.endMs,
                    endTime: formatDate(end, 'HH:mm'),
                    favourited: this.#favouritedActivityIds.has(activity.id),
                    hidden: !activity.visible,
                    locationLabel: formatProgramLocationLabel(this.#program, slot.locationId),
                    ...(ongoing ? { ongoing: true } : undefined),
                    progress: timing.progress,
                    startMs: slot.startMs,
                    startTime: formatDate(start, 'HH:mm'),
                    state: timing.state,
                    ticketed: this.#ticketedActivityIds.has(activity.id),
                    timeslotId: slot.id,
                    title: activity.title,
                };

                if (ongoing) {
                    day.ongoing.push(session);
                    allOngoing.push(session);
                    continue;
                }

                const blockId = ProgrammeSchedule.getTimeBlockForHour(start.hour);
                const pushSession = (
                    targetDay: DayAccumulator, targetBlock: ProgrammeTimeBlockId) =>
                {
                    let bucket = targetDay.blockMap.get(targetBlock);
                    if (!bucket) {
                        bucket = [];
                        targetDay.blockMap.set(targetBlock, bucket);
                    }
                    bucket.push(session);
                };

                pushSession(day, blockId);
                if (session.state === 'active' &&
                    (dateKey !== currentLogicalKey || blockId !== currentBlockId))
                {
                    pushSession(
                        getOrCreateDay(currentLogicalKey, currentLogicalDate), currentBlockId);
                }

                if (includeLookahead &&
                    slot.startMs >= nextBoundaryStartMs &&
                    slot.startMs <= nextBoundaryStartMs + kLookaheadWindowMs)
                {
                    lookaheadSessions.push(session);
                }
            }
        }

        if (lookaheadSessions.length > 0) {
            lookaheadSessions.sort(compareSessions);
            getOrCreateDay(currentLogicalKey, currentLogicalDate);
        }

        const days = [ ...dayMap.values() ]
            .sort((lhs, rhs) => lhs.dateKey.localeCompare(rhs.dateKey))
            .map((day): ProgrammeDay => {
                day.ongoing.sort(compareSessions);

                const blocks: ProgrammeTimeBlock[] = [];
                for (const block of kTimeBlocks) {
                    const sessions = day.blockMap.get(block.id);
                    if (!sessions?.length)
                        continue;

                    sessions.sort(compareSessions);
                    const startMs = day.logicalDate
                        .toZonedDateTime({ plainTime: block.startTime, timeZone: this.#timeZone })
                        .epochMilliseconds;
                    const endDate = block.wrapsDay
                        ? day.logicalDate.add({ days: 1 })
                        : day.logicalDate;
                    const endMs = endDate
                        .toZonedDateTime({ plainTime: block.endTime, timeZone: this.#timeZone })
                        .epochMilliseconds;

                    blocks.push({
                        count: sessions.length,
                        id: block.id,
                        label: block.label,
                        ongoing: allOngoing
                            .filter(session => session.startMs < endMs && session.endMs > startMs)
                            .sort(compareSessions),
                        sessions,
                    });
                }

                let now: ProgrammeNowBlock | undefined;
                if (day.dateKey === currentLogicalKey) {
                    const currentBlockSessions = (day.blockMap.get(currentBlockId) ?? [])
                        .filter(session => session.state !== 'past');
                    const nowOngoing = allOngoing
                        .filter(session =>
                            session.state === 'active' ||
                            (session.state !== 'past' &&
                                session.startMs < nextBoundaryStartMs &&
                                session.endMs > this.#nowMs))
                        .sort(compareSessions);

                    if (currentBlockSessions.length > 0 || lookaheadSessions.length > 0) {
                        const hasLookahead = lookaheadSessions.length > 0;
                        now = {
                            blockId: currentBlockId,
                            count: currentBlockSessions.length + lookaheadSessions.length,
                            lookahead: lookaheadSessions,
                            lookaheadBlockLabel: hasLookahead ? nextBlockDef.label : undefined,
                            lookaheadStartTime: hasLookahead ? nextBlockDef.startTime : undefined,
                            ongoing: nowOngoing,
                            sessions: currentBlockSessions,
                        };
                    }
                }

                return {
                    blocks,
                    dateKey: day.dateKey,
                    fullLabel: day.fullLabel,
                    label: day.label,
                    now,
                    ongoing: day.ongoing,
                };
            });

        const activeDay = days.find(day => day.dateKey === currentLogicalKey) ?? days[0];
        let defaultBlockId: ProgrammeBlockSelection | undefined;
        if (activeDay) {
            if (activeDay.dateKey === currentLogicalKey && activeDay.now)
                defaultBlockId = 'now';
            else if (activeDay.dateKey === currentLogicalKey &&
                activeDay.blocks.some(block => block.id === currentBlockId))
                defaultBlockId = currentBlockId;
            else
                defaultBlockId = activeDay.blocks[0]?.id;
        }

        return { days, defaultBlockId, defaultDayKey: activeDay?.dateKey };
    }
}
