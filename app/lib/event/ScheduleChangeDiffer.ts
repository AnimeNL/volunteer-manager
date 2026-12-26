// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ScheduleMutation } from '@lib/database';
import { formatDate } from '@lib/Temporal';

import { kScheduleMutation } from '@lib/database';

/**
 * Kind of net change that occurred for a volunteer on a scheduled shift.
 */
export type ScheduleChangeKind = 'added' | 'removed' | 'moved' | 'changed';

/**
 * Net schedule change computed for a single scheduled shift and volunteer.
 */
export interface ScheduleChangeItem {
    scheduleId: number;
    kind: ScheduleChangeKind;
    shiftName: string;
    previousShiftName?: string;
    start: Temporal.ZonedDateTime;
    end: Temporal.ZonedDateTime;
    previousStart?: Temporal.ZonedDateTime;
    previousEnd?: Temporal.ZonedDateTime;
    summary: string;
    shortSummary: string;
}

/**
 * Mutation row from `tScheduleLogs` joined with shift names.
 */
export interface ScheduleLogEntry {
    mutationId: number;
    scheduleId: number;
    mutation: ScheduleMutation;
    mutationDate: Temporal.ZonedDateTime;
    mutationUserId: number;
    beforeShiftId?: number;
    beforeShiftName?: string;
    beforeTimeStart?: Temporal.ZonedDateTime;
    beforeTimeEnd?: Temporal.ZonedDateTime;
    beforeUserId?: number;
    afterShiftId?: number;
    afterShiftName?: string;
    afterTimeStart?: Temporal.ZonedDateTime;
    afterTimeEnd?: Temporal.ZonedDateTime;
    afterUserId?: number;
}

/**
 * Current state of a `tSchedule` row joined with its shift name.
 */
export interface CurrentScheduleSnapshot {
    scheduleId: number;
    userId?: number;
    shiftId?: number;
    shiftName?: string;
    start: Temporal.ZonedDateTime;
    end: Temporal.ZonedDateTime;
    deleted: boolean;
}

/**
 * Target message format for formatting default schedule change notifications.
 */
export type ScheduleMessageFormat = 'email' | 'sms' | 'whatsapp' | 'whatsapp-template';

interface ShiftState {
    userId?: number;
    shiftId?: number;
    shiftName: string;
    start: Temporal.ZonedDateTime;
    end: Temporal.ZonedDateTime;
}

const kRelevantMutations = new Set<ScheduleMutation>([
    kScheduleMutation.Created,
    kScheduleMutation.Updated,
    kScheduleMutation.Deleted,
]);

const kRelevantMutationsWithSwaps = new Set<ScheduleMutation>([
    ...kRelevantMutations,
    kScheduleMutation.Swapped,
]);

/**
 * Computes net shift changes per volunteer from `tScheduleLogs` and formats succinct messages
 * across e-mail, SMS, and WhatsApp.
 */
export class ScheduleChangeDiffer {
    #eventStartMidnight: Temporal.ZonedDateTime;
    #timeZone: string;

    constructor(eventStartTime: Temporal.ZonedDateTime, timeZone: string) {
        this.#timeZone = timeZone;
        this.#eventStartMidnight = eventStartTime
            .withTimeZone(timeZone)
            .toPlainDate()
            .toZonedDateTime({ timeZone, plainTime: '00:00:00' });
    }

    /**
     * Midnight (`00:00:00`) on the first day of the event in the event's timezone.
     */
    get eventStartMidnight(): Temporal.ZonedDateTime {
        return this.#eventStartMidnight;
    }

    /**
     * Returns the effective notification watermark: `max(scheduleNotified, eventStartMidnight)`.
     */
    getEffectiveWatermark(scheduleNotified?: Temporal.ZonedDateTime): Temporal.ZonedDateTime {
        if (scheduleNotified &&
            scheduleNotified.epochMilliseconds > this.#eventStartMidnight.epochMilliseconds) {
            return scheduleNotified;
        }

        return this.#eventStartMidnight;
    }

    /**
     * Computes net shift changes for `volunteerId` strictly after `watermark`, coalescing
     * intermediate edits and excluding self-edits (`mutationUserId === volunteerId`).
     */
    computeVolunteerChanges(
        volunteerId: number,
        watermark: Temporal.ZonedDateTime,
        logs: readonly ScheduleLogEntry[],
        currentByScheduleId: ReadonlyMap<number, CurrentScheduleSnapshot>,
        options?: { includeSwaps?: boolean },
    ): ScheduleChangeItem[] {
        const logsByScheduleId = this.#groupCandidateLogs(
            volunteerId, watermark, logs, !!options?.includeSwaps);
        const items: ScheduleChangeItem[] = [];

        for (const [ scheduleId, scheduleLogs ] of logsByScheduleId) {
            const current = currentByScheduleId.get(scheduleId);
            const afterState: ShiftState | null = current && !current.deleted
                ? {
                    userId: current.userId,
                    shiftId: current.shiftId,
                    shiftName: current.shiftName ?? 'Unassigned',
                    start: current.start,
                    end: current.end,
                }
                : null;

            const beforeState = this.#rewindLogs(afterState, scheduleLogs);
            const item = this.#diffVolunteerStates(scheduleId, volunteerId, beforeState, afterState);
            if (item)
                items.push(item);
        }

        items.sort((lhs, rhs) =>
            lhs.start.epochMilliseconds - rhs.start.epochMilliseconds ||
            lhs.scheduleId - rhs.scheduleId);

        return items;
    }

    /**
     * Formats a default notification subject and/or body for the given `changes` and `format`.
     */
    formatDefaultMessage(
        format: ScheduleMessageFormat,
        params: {
            firstName: string;
            teamTitle: string;
            changes: readonly ScheduleChangeItem[];
        },
    ): { subject?: string; message: string } {
        const { changes, firstName, teamTitle } = params;

        if (format === 'whatsapp-template') {
            const joined = changes.length > 0
                ? changes.map(change => change.shortSummary).join('; ')
                : 'Please check the volunteer portal for your latest shifts.';
            return { message: joined.replaceAll(/\s+/g, ' ').trim() };
        }

        if (format === 'sms') {
            if (!changes.length) {
                return {
                    message: `Hi ${firstName}, your ${teamTitle} schedule was updated. Check the portal for details.`,
                };
            }

            const list = changes.map(change => change.shortSummary).join('; ');
            return {
                message: `Hi ${firstName}, recent changes were made to your ${teamTitle} schedule: ${list}.`,
            };
        }

        if (format === 'whatsapp') {
            if (!changes.length) {
                return {
                    message: `Hi ${firstName}! A quick update regarding your ${teamTitle} schedule. Please check the volunteer portal for your latest shifts.`,
                };
            }

            const bullets = changes.map(change => `- ${change.shortSummary}`).join('\n');
            return {
                message: [
                    `Hi ${firstName}! Recent changes were made to your ${teamTitle} schedule:`,
                    '',
                    bullets,
                    '',
                    'Please check the volunteer portal for your full schedule.',
                ].join('\n'),
            };
        }

        const count = changes.length;
        const subject = count > 0
            ? `Update to your ${teamTitle} schedule (${count} change${count === 1 ? '' : 's'})`
            : `Update to your ${teamTitle} schedule`;

        if (!count) {
            return {
                subject,
                message: [
                    `Hi ${firstName},`,
                    '',
                    `We wanted to let you know there was a recent update to your ${teamTitle} schedule. Please check the volunteer portal for your latest shifts.`,
                    '',
                    `Thanks,\n${teamTitle}`,
                ].join('\n'),
            };
        }

        const bullets = changes.map(change => `- ${change.summary}`).join('\n');
        return {
            subject,
            message: [
                `Hi ${firstName},`,
                '',
                `Recent changes were made to your ${teamTitle} schedule:`,
                '',
                bullets,
                '',
                'Please check the volunteer portal to review your updated shifts and let us know if anything conflicts.',
                '',
                `Thanks,\n${teamTitle}`,
            ].join('\n'),
        };
    }

    #groupCandidateLogs(
        volunteerId: number,
        watermark: Temporal.ZonedDateTime,
        logs: readonly ScheduleLogEntry[],
        includeSwaps: boolean,
    ): Map<number, ScheduleLogEntry[]> {
        const grouped = new Map<number, ScheduleLogEntry[]>();
        const watermarkMs = watermark.epochMilliseconds;
        const relevantMutations = includeSwaps ? kRelevantMutationsWithSwaps : kRelevantMutations;

        for (const entry of logs) {
            if (entry.mutationDate.epochMilliseconds <= watermarkMs)
                continue;
            if (!relevantMutations.has(entry.mutation))
                continue;

            let list = grouped.get(entry.scheduleId);
            if (!list) {
                list = [];
                grouped.set(entry.scheduleId, list);
            }
            list.push(entry);
        }

        for (const [ scheduleId, scheduleLogs ] of grouped) {
            const hasOtherTouchForVolunteer = scheduleLogs.some(entry =>
                entry.mutationUserId !== volunteerId &&
                (entry.beforeUserId === volunteerId || entry.afterUserId === volunteerId));

            if (!hasOtherTouchForVolunteer)
                grouped.delete(scheduleId);
        }

        return grouped;
    }

    #rewindLogs(
        afterState: ShiftState | null,
        scheduleLogs: readonly ScheduleLogEntry[],
    ): ShiftState | null {
        const descending = [ ...scheduleLogs ].sort((lhs, rhs) =>
            rhs.mutationDate.epochMilliseconds - lhs.mutationDate.epochMilliseconds ||
            rhs.mutationId - lhs.mutationId);

        let state: ShiftState | null = afterState ? { ...afterState } : null;

        for (const entry of descending) {
            if (entry.mutation === kScheduleMutation.Created) {
                state = null;
                continue;
            }

            if (entry.mutation === kScheduleMutation.Deleted) {
                if (entry.beforeTimeStart && entry.beforeTimeEnd) {
                    state = {
                        userId: entry.beforeUserId,
                        shiftId: entry.beforeShiftId,
                        shiftName: entry.beforeShiftName ?? 'Unassigned',
                        start: entry.beforeTimeStart,
                        end: entry.beforeTimeEnd,
                    };
                }
                continue;
            }

            if (entry.mutation === kScheduleMutation.Swapped && state !== null) {
                state.userId = entry.beforeUserId;
                continue;
            }

            if (entry.mutation === kScheduleMutation.Updated && state !== null) {
                if (entry.beforeTimeStart && entry.afterTimeStart)
                    state.start = entry.beforeTimeStart;
                if (entry.beforeTimeEnd && entry.afterTimeEnd)
                    state.end = entry.beforeTimeEnd;
                if (entry.afterShiftId !== undefined) {
                    state.shiftId = entry.beforeShiftId;
                    state.shiftName = entry.beforeShiftName ?? 'Unassigned';
                }
                if (entry.afterUserId !== undefined ||
                    (entry.beforeUserId !== undefined && state.userId === undefined)) {
                    state.userId = entry.beforeUserId;
                }
            }
        }

        return state;
    }

    #diffVolunteerStates(
        scheduleId: number,
        volunteerId: number,
        beforeState: ShiftState | null,
        afterState: ShiftState | null,
    ): ScheduleChangeItem | undefined {
        const hadBefore = beforeState !== null && beforeState.userId === volunteerId;
        const hasAfter = afterState !== null && afterState.userId === volunteerId;

        if (!hadBefore && !hasAfter)
            return undefined;

        if (!hadBefore && hasAfter && afterState) {
            const range = this.formatRange(afterState.start, afterState.end);
            return {
                scheduleId,
                kind: 'added',
                shiftName: afterState.shiftName,
                start: afterState.start,
                end: afterState.end,
                summary: `Added ${afterState.shiftName}: ${range}`,
                shortSummary: `Added: ${afterState.shiftName} (${range})`,
            };
        }

        if (hadBefore && !hasAfter && beforeState) {
            const range = this.formatRange(beforeState.start, beforeState.end);
            return {
                scheduleId,
                kind: 'removed',
                shiftName: beforeState.shiftName,
                start: beforeState.start,
                end: beforeState.end,
                summary: `Removed ${beforeState.shiftName}: ${range}`,
                shortSummary: `Removed: ${beforeState.shiftName} (${range})`,
            };
        }

        if (!beforeState || !afterState)
            return undefined;

        const sameShift = beforeState.shiftId === afterState.shiftId;
        const sameStart =
            Temporal.ZonedDateTime.compare(beforeState.start, afterState.start) === 0;
        const sameEnd =
            Temporal.ZonedDateTime.compare(beforeState.end, afterState.end) === 0;

        if (sameShift && sameStart && sameEnd)
            return undefined;

        const afterRange = this.formatRange(afterState.start, afterState.end);
        const beforeRange = this.formatRange(beforeState.start, beforeState.end);

        if (!sameShift) {
            return {
                scheduleId,
                kind: 'changed',
                shiftName: afterState.shiftName,
                previousShiftName: beforeState.shiftName,
                start: afterState.start,
                end: afterState.end,
                previousStart: beforeState.start,
                previousEnd: beforeState.end,
                summary: `Changed ${beforeState.shiftName} to ${afterState.shiftName}: ${afterRange}`,
                shortSummary: `Changed: ${beforeState.shiftName} -> ${afterState.shiftName} (${afterRange})`,
            };
        }

        return {
            scheduleId,
            kind: 'moved',
            shiftName: afterState.shiftName,
            start: afterState.start,
            end: afterState.end,
            previousStart: beforeState.start,
            previousEnd: beforeState.end,
            summary: `Moved ${afterState.shiftName}: ${beforeRange} -> ${afterRange}`,
            shortSummary: `Moved: ${afterState.shiftName} ${beforeRange} -> ${afterRange}`,
        };
    }

    /**
     * Formats a shift time range in the event's timezone, omitting the end day when both instants
     * fall on the same local date.
     */
    formatRange(
        start: Temporal.ZonedDateTime,
        end: Temporal.ZonedDateTime,
        separator = '-',
    ): string {
        const localStart = start.withTimeZone(this.#timeZone);
        const localEnd = end.withTimeZone(this.#timeZone);
        const sameDay = Temporal.PlainDate.compare(
            localStart.toPlainDate(), localEnd.toPlainDate()) === 0;

        const startText = formatDate(localStart, 'ddd HH:mm');
        const endText = formatDate(localEnd, sameDay ? 'HH:mm' : 'ddd HH:mm');
        return `${startText}${separator}${endText}`;
    }
}
