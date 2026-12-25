// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventTimeslot, ScheduleProgram } from '@lib/event';
import { formatDate } from '@lib/Temporal';
import { formatProgramLocationLabel, getLogicalDate, getTimeslotTiming,
    toEventTime } from '../lib/programTime';

/**
 * Default minimum timeslot duration (in minutes) before an event is classified as ongoing.
 */
const kDefaultOngoingThresholdMinutes = 180;

/**
 * Number of milliseconds in one minute.
 */
const kMinutesToMs = 60 * 1000;

/**
 * Remaining time in the current block below which upcoming sessions from the next block are
 * previewed inside the `Now` view.
 */
const kLookaheadTriggerMs = 60 * kMinutesToMs;

/**
 * Start-time window into the next block included inside the `Now` view once the look-ahead
 * trigger threshold is reached (inclusive).
 */
const kLookaheadWindowMs = 15 * kMinutesToMs;

/**
 * Logical hour of the morning at which a festival day starts.
 */
const kLogicalDayStartHour = 4;

/**
 * Identifier for one of the four chronological time blocks within a festival day.
 */
export type ProgrammeTimeBlockId = 'afternoon' | 'evening' | 'late-night' | 'morning';

/**
 * Selectable programme view entry: one of the four time blocks or the live `now` view.
 */
type ProgrammeBlockSelection = ProgrammeTimeBlockId | 'now';

/**
 * Ordered metadata for the four time blocks within a logical festival day.
 */
const kTimeBlockDefinitions: readonly { id: ProgrammeTimeBlockId; label: string }[] = [
    { id: 'morning', label: 'Morning' },
    { id: 'afternoon', label: 'Afternoon' },
    { id: 'evening', label: 'Evening' },
    { id: 'late-night', label: 'Late night' },
];

/**
 * Single chronological programme session rendered in the Programme view.
 */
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

/**
 * Non-empty time block within a festival day, carrying its session count for the block picker.
 */
interface ProgrammeTimeBlock {
    count: number;
    id: ProgrammeTimeBlockId;
    label: string;
    ongoing: ProgrammeSession[];
    sessions: ProgrammeSession[];
}

/**
 * Live `Now` view data for the current logical day, holding active and upcoming sessions in the
 * current block plus optional next-block look-ahead sessions near the block boundary.
 */
interface ProgrammeNowBlock {
    blockId: ProgrammeTimeBlockId;
    count: number;
    lookahead: ProgrammeSession[];
    lookaheadBlockLabel?: string;
    lookaheadStartTime?: string;
    ongoing: ProgrammeSession[];
    sessions: ProgrammeSession[];
}

/**
 * Logical festival day containing ongoing/all-day spaces and non-empty chronological time blocks.
 */
export interface ProgrammeDay {
    blocks: ProgrammeTimeBlock[];
    dateKey: string;
    fullLabel: string;
    label: string;
    now?: ProgrammeNowBlock;
    ongoing: ProgrammeSession[];
}

/**
 * Serialisable programme view payload passed to the `/areas` Programme client view.
 */
export interface ProgrammeViewData {
    days: ProgrammeDay[];
    defaultBlockId?: ProgrammeBlockSelection;
    defaultDayKey?: string;
}

/**
 * Options controlling ongoing classification and user-specific badges in `ProgrammeSchedule`.
 */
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
        const thresholdMinutes =
            options.ongoingThresholdMinutes && options.ongoingThresholdMinutes > 0
                ? options.ongoingThresholdMinutes
                : kDefaultOngoingThresholdMinutes;

        this.#favouritedActivityIds = options.favouritedActivityIds ?? new Set();
        this.#nowMs = nowMs;
        this.#ongoingThresholdMs = thresholdMinutes * kMinutesToMs;
        this.#program = program;
        this.#ticketedActivityIds = options.ticketedActivityIds ?? new Set();
        this.#timeZone = timeZone;
    }

    /**
     * Maps a local wall-clock hour (`0..23`) to its chronological block within a logical festival
     * day (`04:00` rollover): Morning (`04:00–12:59`), Afternoon (`13:00–16:59`), Evening
     * (`17:00–20:59`), and Late night (`21:00–03:59`).
     */
    static getTimeBlockForHour(hour: number): ProgrammeTimeBlockId {
        if (hour >= kLogicalDayStartHour && hour < 13)
            return 'morning';
        if (hour >= 13 && hour < 17)
            return 'afternoon';
        if (hour >= 17 && hour < 21)
            return 'evening';

        return 'late-night';
    }

    /**
     * Builds the day-grouped, block-bucketed programme view model and computes smart defaults for
     * the initial active day and time block.
     */
    build(): ProgrammeViewData {
        const dayMap = new Map<string, DayAccumulator>();
        const allOngoing: ProgrammeSession[] = [];
        const lookaheadSessions: ProgrammeSession[] = [];
        const currentTime = toEventTime(this.#nowMs, this.#timeZone);
        const currentLogicalDate = getLogicalDate(currentTime);
        const currentLogicalKey = currentLogicalDate.toString();
        const currentBlockId = ProgrammeSchedule.getTimeBlockForHour(currentTime.hour);
        const nextBoundary =
            getNextBlockBoundary(currentBlockId, currentLogicalDate, this.#timeZone);
        const includeLookahead = nextBoundary.startMs > this.#nowMs &&
            nextBoundary.startMs - this.#nowMs <= kLookaheadTriggerMs;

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

        const addToBlock = (
            day: DayAccumulator,
            blockId: ProgrammeTimeBlockId,
            session: ProgrammeSession): void =>
        {
            let bucket = day.blockMap.get(blockId);
            if (!bucket) {
                bucket = [];
                day.blockMap.set(blockId, bucket);
            }
            bucket.push(session);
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

                const isOngoing = this.#isOngoingTimeslot(slot);
                const timing = getTimeslotTiming(slot.startMs, slot.endMs, this.#nowMs);
                const session: ProgrammeSession = {
                    activityId: activity.id,
                    adultsOnly: Boolean(activity.adultsOnly),
                    endMs: slot.endMs,
                    endTime: formatDate(end, 'HH:mm'),
                    favourited: this.#favouritedActivityIds.has(activity.id),
                    hidden: !activity.visible,
                    locationLabel: formatProgramLocationLabel(this.#program, slot.locationId),
                    ...(isOngoing ? { ongoing: true } : undefined),
                    progress: timing.progress,
                    startMs: slot.startMs,
                    startTime: formatDate(start, 'HH:mm'),
                    state: timing.state,
                    ticketed: this.#ticketedActivityIds.has(activity.id),
                    timeslotId: slot.id,
                    title: activity.title,
                };

                if (isOngoing) {
                    day.ongoing.push(session);
                    allOngoing.push(session);
                } else {
                    const blockId = ProgrammeSchedule.getTimeBlockForHour(start.hour);
                    addToBlock(day, blockId, session);

                    if (session.state === 'active' &&
                        (dateKey !== currentLogicalKey || blockId !== currentBlockId))
                    {
                        const currentDay = getOrCreateDay(currentLogicalKey, currentLogicalDate);
                        addToBlock(currentDay, currentBlockId, session);
                    }

                    if (includeLookahead &&
                        slot.startMs >= nextBoundary.startMs &&
                        slot.startMs <= nextBoundary.startMs + kLookaheadWindowMs)
                    {
                        lookaheadSessions.push(session);
                    }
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
                for (const definition of kTimeBlockDefinitions) {
                    const sessions = day.blockMap.get(definition.id);
                    if (!sessions?.length)
                        continue;

                    sessions.sort(compareSessions);
                    const window = getBlockWindowMs(definition.id, day.logicalDate, this.#timeZone);
                    blocks.push({
                        count: sessions.length,
                        id: definition.id,
                        label: definition.label,
                        ongoing: filterOverlappingOngoing(allOngoing, window.startMs, window.endMs),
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
                                session.startMs < nextBoundary.startMs &&
                                session.endMs > this.#nowMs))
                        .sort(compareSessions);

                    if (currentBlockSessions.length > 0 || lookaheadSessions.length > 0) {
                        now = {
                            blockId: currentBlockId,
                            count: currentBlockSessions.length + lookaheadSessions.length,
                            lookahead: lookaheadSessions,
                            lookaheadBlockLabel: lookaheadSessions.length > 0
                                ? nextBoundary.label
                                : undefined,
                            lookaheadStartTime: lookaheadSessions.length > 0
                                ? nextBoundary.startTime
                                : undefined,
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
            if (activeDay.dateKey === currentLogicalKey && activeDay.now) {
                defaultBlockId = 'now';
            } else if (activeDay.dateKey === currentLogicalKey &&
                activeDay.blocks.some(block => block.id === currentBlockId))
            {
                defaultBlockId = currentBlockId;
            } else {
                defaultBlockId = activeDay.blocks[0]?.id;
            }
        }

        return {
            days,
            defaultBlockId,
            defaultDayKey: activeDay?.dateKey,
        };
    }

    #isOngoingTimeslot(slot: EventTimeslot): boolean {
        if (slot.endMs - slot.startMs >= this.#ongoingThresholdMs)
            return true;

        return this.#program.getSingleActivityForLocation(slot.locationId) !== undefined;
    }
}

function getBlockWindowMs(
    blockId: ProgrammeTimeBlockId,
    logicalDate: Temporal.PlainDate,
    timeZone: string): { endMs: number; startMs: number }
{
    let startTime: string;
    let endDate = logicalDate;
    let endTime: string;

    switch (blockId) {
        case 'morning':
            startTime = '04:00';
            endTime = '13:00';
            break;
        case 'afternoon':
            startTime = '13:00';
            endTime = '17:00';
            break;
        case 'evening':
            startTime = '17:00';
            endTime = '21:00';
            break;
        case 'late-night':
            startTime = '21:00';
            endDate = logicalDate.add({ days: 1 });
            endTime = '04:00';
            break;
    }

    const startZdt = logicalDate.toZonedDateTime({ plainTime: startTime, timeZone });
    const endZdt = endDate.toZonedDateTime({ plainTime: endTime, timeZone });
    return {
        endMs: endZdt.epochMilliseconds,
        startMs: startZdt.epochMilliseconds,
    };
}

function filterOverlappingOngoing(
    ongoing: readonly ProgrammeSession[],
    startMs: number,
    endMs: number): ProgrammeSession[]
{
    return ongoing
        .filter(session => session.startMs < endMs && session.endMs > startMs)
        .sort(compareSessions);
}

function getNextBlockBoundary(
    blockId: ProgrammeTimeBlockId,
    logicalDate: Temporal.PlainDate,
    timeZone: string): { label: string; startMs: number; startTime: string }
{
    let targetDate = logicalDate;
    let label: string;
    let startTime: string;

    switch (blockId) {
        case 'morning':
            label = 'Afternoon';
            startTime = '13:00';
            break;
        case 'afternoon':
            label = 'Evening';
            startTime = '17:00';
            break;
        case 'evening':
            label = 'Late night';
            startTime = '21:00';
            break;
        case 'late-night':
            targetDate = logicalDate.add({ days: 1 });
            label = 'Morning';
            startTime = '04:00';
            break;
    }

    const boundary = targetDate.toZonedDateTime({ plainTime: startTime, timeZone });
    return { label, startMs: boundary.epochMilliseconds, startTime };
}

function compareSessions(lhs: ProgrammeSession, rhs: ProgrammeSession): number {
    return lhs.startMs - rhs.startMs ||
        lhs.endMs - rhs.endMs ||
        lhs.title.localeCompare(rhs.title);
}
