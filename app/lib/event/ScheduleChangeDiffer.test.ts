// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { ScheduleChangeDiffer, type CurrentScheduleSnapshot, type ScheduleLogEntry }
    from './ScheduleChangeDiffer';

import { kScheduleMutation } from '@lib/database';

function zdt(iso: string): Temporal.ZonedDateTime {
    return Temporal.ZonedDateTime.from(iso);
}

describe('ScheduleChangeDiffer', () => {
    const kTimeZone = 'Europe/Amsterdam';
    const kEventStart = zdt('2026-06-12T11:00:00+02:00[Europe/Amsterdam]');
    const differ = new ScheduleChangeDiffer(kEventStart, kTimeZone);

    it('computes effective watermark from event start midnight or later scheduleNotified', () => {
        expect(differ.eventStartMidnight.toString()).toBe(
            '2026-06-12T00:00:00+02:00[Europe/Amsterdam]');
        expect(differ.getEffectiveWatermark(undefined).epochMilliseconds)
            .toBe(differ.eventStartMidnight.epochMilliseconds);

        const preEvent = zdt('2026-06-11T22:00:00+02:00[Europe/Amsterdam]');
        expect(differ.getEffectiveWatermark(preEvent).epochMilliseconds)
            .toBe(differ.eventStartMidnight.epochMilliseconds);

        const postStart = zdt('2026-06-12T15:30:00+02:00[Europe/Amsterdam]');
        expect(differ.getEffectiveWatermark(postStart).epochMilliseconds)
            .toBe(postStart.epochMilliseconds);
    });

    it('coalesces multiple drags and cancels out reverted time changes', () => {
        const watermark = differ.eventStartMidnight;
        const current = new Map<number, CurrentScheduleSnapshot>([
            [ 10, {
                scheduleId: 10,
                userId: 5,
                shiftId: 100,
                shiftName: 'Badge Check',
                start: zdt('2026-06-12T17:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-12T19:00:00+02:00[Europe/Amsterdam]'),
                deleted: false,
            } ],
            [ 11, {
                scheduleId: 11,
                userId: 5,
                shiftId: 101,
                shiftName: 'Info Desk',
                start: zdt('2026-06-12T14:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-12T16:00:00+02:00[Europe/Amsterdam]'),
                deleted: false,
            } ],
        ]);

        const logs: ScheduleLogEntry[] = [
            {
                mutationId: 1,
                scheduleId: 10,
                mutation: kScheduleMutation.Updated,
                mutationDate: zdt('2026-06-12T12:00:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                beforeUserId: 5,
                beforeShiftId: 100,
                beforeShiftName: 'Badge Check',
                beforeTimeStart: zdt('2026-06-12T15:00:00+02:00[Europe/Amsterdam]'),
                beforeTimeEnd: zdt('2026-06-12T17:00:00+02:00[Europe/Amsterdam]'),
                afterTimeStart: zdt('2026-06-12T16:00:00+02:00[Europe/Amsterdam]'),
                afterTimeEnd: zdt('2026-06-12T18:00:00+02:00[Europe/Amsterdam]'),
            },
            {
                mutationId: 2,
                scheduleId: 10,
                mutation: kScheduleMutation.Updated,
                mutationDate: zdt('2026-06-12T12:05:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                beforeUserId: 5,
                beforeShiftId: 100,
                beforeShiftName: 'Badge Check',
                beforeTimeStart: zdt('2026-06-12T16:00:00+02:00[Europe/Amsterdam]'),
                beforeTimeEnd: zdt('2026-06-12T18:00:00+02:00[Europe/Amsterdam]'),
                afterTimeStart: zdt('2026-06-12T17:00:00+02:00[Europe/Amsterdam]'),
                afterTimeEnd: zdt('2026-06-12T19:00:00+02:00[Europe/Amsterdam]'),
            },
            {
                mutationId: 3,
                scheduleId: 11,
                mutation: kScheduleMutation.Updated,
                mutationDate: zdt('2026-06-12T12:10:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                beforeUserId: 5,
                beforeShiftId: 101,
                beforeShiftName: 'Info Desk',
                beforeTimeStart: zdt('2026-06-12T14:00:00+02:00[Europe/Amsterdam]'),
                beforeTimeEnd: zdt('2026-06-12T16:00:00+02:00[Europe/Amsterdam]'),
                afterTimeStart: zdt('2026-06-12T15:00:00+02:00[Europe/Amsterdam]'),
                afterTimeEnd: zdt('2026-06-12T17:00:00+02:00[Europe/Amsterdam]'),
            },
            {
                mutationId: 4,
                scheduleId: 11,
                mutation: kScheduleMutation.Updated,
                mutationDate: zdt('2026-06-12T12:12:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                beforeUserId: 5,
                beforeShiftId: 101,
                beforeShiftName: 'Info Desk',
                beforeTimeStart: zdt('2026-06-12T15:00:00+02:00[Europe/Amsterdam]'),
                beforeTimeEnd: zdt('2026-06-12T17:00:00+02:00[Europe/Amsterdam]'),
                afterTimeStart: zdt('2026-06-12T14:00:00+02:00[Europe/Amsterdam]'),
                afterTimeEnd: zdt('2026-06-12T16:00:00+02:00[Europe/Amsterdam]'),
            },
        ];

        const changes = differ.computeVolunteerChanges(5, watermark, logs, current);
        expect(changes).toHaveLength(1);
        expect(changes[0].kind).toBe('moved');
        expect(changes[0].summary).toBe('Moved Badge Check: Fri 15:00-17:00 -> Fri 17:00-19:00');
    });

    it('cancels created-then-deleted shifts and collapses created-then-updated to added', () => {
        const watermark = differ.eventStartMidnight;
        const current = new Map<number, CurrentScheduleSnapshot>([
            [ 20, {
                scheduleId: 20,
                userId: 5,
                shiftId: 100,
                shiftName: 'Main Entrance',
                start: zdt('2026-06-13T14:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-13T17:00:00+02:00[Europe/Amsterdam]'),
                deleted: true,
            } ],
            [ 21, {
                scheduleId: 21,
                userId: 5,
                shiftId: 102,
                shiftName: 'Coat Check',
                start: zdt('2026-06-13T18:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-13T21:00:00+02:00[Europe/Amsterdam]'),
                deleted: false,
            } ],
        ]);

        const logs: ScheduleLogEntry[] = [
            {
                mutationId: 10,
                scheduleId: 20,
                mutation: kScheduleMutation.Created,
                mutationDate: zdt('2026-06-12T13:00:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                afterUserId: 5,
                afterShiftId: 100,
                afterShiftName: 'Main Entrance',
                afterTimeStart: zdt('2026-06-13T14:00:00+02:00[Europe/Amsterdam]'),
                afterTimeEnd: zdt('2026-06-13T17:00:00+02:00[Europe/Amsterdam]'),
            },
            {
                mutationId: 11,
                scheduleId: 20,
                mutation: kScheduleMutation.Deleted,
                mutationDate: zdt('2026-06-12T13:05:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                beforeUserId: 5,
                beforeShiftId: 100,
                beforeShiftName: 'Main Entrance',
                beforeTimeStart: zdt('2026-06-13T14:00:00+02:00[Europe/Amsterdam]'),
                beforeTimeEnd: zdt('2026-06-13T17:00:00+02:00[Europe/Amsterdam]'),
            },
            {
                mutationId: 12,
                scheduleId: 21,
                mutation: kScheduleMutation.Created,
                mutationDate: zdt('2026-06-12T13:10:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                afterUserId: 5,
                afterShiftId: 100,
                afterShiftName: 'Main Entrance',
                afterTimeStart: zdt('2026-06-13T17:00:00+02:00[Europe/Amsterdam]'),
                afterTimeEnd: zdt('2026-06-13T20:00:00+02:00[Europe/Amsterdam]'),
            },
            {
                mutationId: 13,
                scheduleId: 21,
                mutation: kScheduleMutation.Updated,
                mutationDate: zdt('2026-06-12T13:15:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                beforeUserId: 5,
                beforeShiftId: 100,
                beforeShiftName: 'Main Entrance',
                beforeTimeStart: zdt('2026-06-13T17:00:00+02:00[Europe/Amsterdam]'),
                beforeTimeEnd: zdt('2026-06-13T20:00:00+02:00[Europe/Amsterdam]'),
                afterShiftId: 102,
                afterShiftName: 'Coat Check',
                afterTimeStart: zdt('2026-06-13T18:00:00+02:00[Europe/Amsterdam]'),
                afterTimeEnd: zdt('2026-06-13T21:00:00+02:00[Europe/Amsterdam]'),
            },
        ];

        const changes = differ.computeVolunteerChanges(5, watermark, logs, current);
        expect(changes).toHaveLength(1);
        expect(changes[0].kind).toBe('added');
        expect(changes[0].summary).toBe('Added Coat Check: Sat 18:00-21:00');
    });

    it('emits removed/added on reassignment and unassignment', () => {
        const watermark = differ.eventStartMidnight;
        const current = new Map<number, CurrentScheduleSnapshot>([
            [ 30, {
                scheduleId: 30,
                userId: 6,
                shiftId: 100,
                shiftName: 'Main Entrance',
                start: zdt('2026-06-14T10:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-14T12:00:00+02:00[Europe/Amsterdam]'),
                deleted: false,
            } ],
            [ 31, {
                scheduleId: 31,
                userId: undefined,
                shiftId: 101,
                shiftName: 'Info Desk',
                start: zdt('2026-06-14T13:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-14T15:00:00+02:00[Europe/Amsterdam]'),
                deleted: false,
            } ],
        ]);

        const logs: ScheduleLogEntry[] = [
            {
                mutationId: 20,
                scheduleId: 30,
                mutation: kScheduleMutation.Updated,
                mutationDate: zdt('2026-06-12T14:00:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                beforeUserId: 5,
                beforeShiftId: 100,
                beforeShiftName: 'Main Entrance',
                afterUserId: 6,
            },
            {
                mutationId: 21,
                scheduleId: 31,
                mutation: kScheduleMutation.Updated,
                mutationDate: zdt('2026-06-12T14:05:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                beforeUserId: 5,
                beforeShiftId: 101,
                beforeShiftName: 'Info Desk',
                afterUserId: undefined,
            },
        ];

        const removedFor5 = differ.computeVolunteerChanges(5, watermark, logs, current);
        expect(removedFor5.map(c => `${c.kind}:${c.shiftName}`)).toEqual([
            'removed:Main Entrance',
            'removed:Info Desk',
        ]);

        const addedFor6 = differ.computeVolunteerChanges(6, watermark, logs, current);
        expect(addedFor6).toHaveLength(1);
        expect(addedFor6[0].kind).toBe('added');
        expect(addedFor6[0].summary).toBe('Added Main Entrance: Sun 10:00-12:00');
    });

    it('excludes self-edits and secondary mutations while preserving lead edits', () => {
        const watermark = differ.eventStartMidnight;
        const current = new Map<number, CurrentScheduleSnapshot>([
            [ 40, {
                scheduleId: 40,
                userId: 5,
                shiftId: 100,
                shiftName: 'Night Watch',
                start: zdt('2026-06-12T23:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-13T02:00:00+02:00[Europe/Amsterdam]'),
                deleted: false,
            } ],
            [ 41, {
                scheduleId: 41,
                userId: 5,
                shiftId: 101,
                shiftName: 'Info Desk',
                start: zdt('2026-06-13T10:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-13T12:00:00+02:00[Europe/Amsterdam]'),
                deleted: false,
            } ],
        ]);

        const logs: ScheduleLogEntry[] = [
            {
                mutationId: 30,
                scheduleId: 40,
                mutation: kScheduleMutation.Created,
                mutationDate: zdt('2026-06-12T15:00:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 5, // self-claimed open shift
                afterUserId: 5,
                afterShiftId: 100,
                afterShiftName: 'Night Watch',
                afterTimeStart: zdt('2026-06-12T23:00:00+02:00[Europe/Amsterdam]'),
                afterTimeEnd: zdt('2026-06-13T02:00:00+02:00[Europe/Amsterdam]'),
            },
            {
                mutationId: 31,
                scheduleId: 41,
                mutation: kScheduleMutation.Opened,
                mutationDate: zdt('2026-06-12T15:05:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 1,
                beforeUserId: 5,
                beforeShiftId: 101,
                beforeShiftName: 'Info Desk',
            },
        ];

        const changes = differ.computeVolunteerChanges(5, watermark, logs, current);
        expect(changes).toHaveLength(0);
    });

    it('surfaces peer-accepted swaps when includeSwaps is enabled and ignores them otherwise', () => {
        const watermark = differ.eventStartMidnight;
        const current = new Map<number, CurrentScheduleSnapshot>([
            [ 60, {
                scheduleId: 60,
                userId: 6,
                shiftId: 100,
                shiftName: 'Badge Check',
                start: zdt('2026-06-13T10:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-13T12:00:00+02:00[Europe/Amsterdam]'),
                deleted: false,
            } ],
            [ 61, {
                scheduleId: 61,
                userId: 5,
                shiftId: 101,
                shiftName: 'Theatre Queue',
                start: zdt('2026-06-13T14:00:00+02:00[Europe/Amsterdam]'),
                end: zdt('2026-06-13T16:00:00+02:00[Europe/Amsterdam]'),
                deleted: false,
            } ],
        ]);

        const logs: ScheduleLogEntry[] = [
            {
                mutationId: 40,
                scheduleId: 60,
                mutation: kScheduleMutation.Swapped,
                mutationDate: zdt('2026-06-12T16:00:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 6,
                beforeUserId: 5,
                beforeShiftId: 100,
                beforeShiftName: 'Badge Check',
                afterUserId: 6,
            },
            {
                mutationId: 41,
                scheduleId: 61,
                mutation: kScheduleMutation.Swapped,
                mutationDate: zdt('2026-06-12T16:00:00+02:00[Europe/Amsterdam]'),
                mutationUserId: 6,
                beforeUserId: 6,
                beforeShiftId: 101,
                beforeShiftName: 'Theatre Queue',
                afterUserId: 5,
            },
        ];

        expect(differ.computeVolunteerChanges(5, watermark, logs, current)).toHaveLength(0);

        const forRequester = differ.computeVolunteerChanges(
            5, watermark, logs, current, { includeSwaps: true });
        expect(forRequester.map(change => `${change.kind}:${change.shiftName}`)).toEqual([
            'removed:Badge Check',
            'added:Theatre Queue',
        ]);

        expect(differ.computeVolunteerChanges(
            6, watermark, logs, current, { includeSwaps: true })).toHaveLength(0);
    });

    it('formats cross-midnight ranges and channel-specific messages', () => {
        const item = {
            scheduleId: 50,
            kind: 'added' as const,
            shiftName: 'Night Watch',
            start: zdt('2026-06-12T23:00:00+02:00[Europe/Amsterdam]'),
            end: zdt('2026-06-13T02:00:00+02:00[Europe/Amsterdam]'),
            summary: 'Added Night Watch: Fri 23:00-Sat 02:00',
            shortSummary: 'Added: Night Watch (Fri 23:00-Sat 02:00)',
        };

        const tpl = differ.formatDefaultMessage('whatsapp-template', {
            firstName: 'Cathelijne',
            teamTitle: 'Stewards',
            changes: [ item ],
        });
        expect(tpl.message).toBe('Added: Night Watch (Fri 23:00-Sat 02:00)');
        expect(tpl.message).not.toContain('\n');

        const email = differ.formatDefaultMessage('email', {
            firstName: 'Cathelijne',
            teamTitle: 'Stewards',
            changes: [ item ],
        });
        expect(email.subject).toBe('Update to your Stewards schedule (1 change)');
        expect(email.message).toContain('- Added Night Watch: Fri 23:00-Sat 02:00');
    });
});
