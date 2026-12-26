// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

const afterCallbacks: (() => unknown)[] = [];
const mockReadUserSetting = vi.fn();
const mockWriteUserSetting = vi.fn();
const mockLoadInputs = vi.fn();

vi.mock('next/server', () => ({ after: (cb: () => unknown) => afterCallbacks.push(cb) }));
vi.mock('@lib/UserSettings', () => ({
    readUserSetting: (...args: unknown[]) => mockReadUserSetting(...args),
    writeUserSetting: (...args: unknown[]) => mockWriteUserSetting(...args),
}));
vi.mock('@lib/event', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/event')>();
    return { ...actual, loadScheduleChangeInputs: (...args: unknown[]) => mockLoadInputs(...args) };
});

import { Cache } from '@lib/cache';
import { ScheduleChangeTracker } from './ScheduleChangeTracker';

import { kScheduleMutation } from '@lib/database';

const zdt = (iso: string) => Temporal.ZonedDateTime.from(`${iso}+02:00[Europe/Amsterdam]`);
const kEvent = { id: 1, startTime: zdt('2026-06-12T11:00:00'), timeZone: 'Europe/Amsterdam' };

function makeCreated(id: number, name: string, start: string, end: string, at: string) {
    const [ s, e, m ] = [ zdt(start), zdt(end), zdt(at) ];
    return {
        log: {
            mutationId: id, scheduleId: id, mutation: kScheduleMutation.Created, mutationDate: m,
            mutationUserId: 1, afterUserId: 5, afterShiftId: id, afterShiftName: name,
            afterTimeStart: s, afterTimeEnd: e,
        },
        snapshot: { scheduleId: id, userId: 5, shiftId: id, shiftName: name, start: s, end: e, deleted: false },
    };
}

function sampleInputs() {
    const past = makeCreated(10, 'Past Shift', '2026-06-12T10:00:00', '2026-06-12T12:00:00', '2026-06-12T14:00:00');
    const next = makeCreated(11, 'Badge Check', '2026-06-13T13:00:00', '2026-06-13T15:00:00', '2026-06-12T14:05:00');
    return {
        logs: [ past.log, next.log ],
        currentByScheduleId: new Map([ [ 10, past.snapshot ], [ 11, next.snapshot ] ]),
    };
}

describe('ScheduleChangeTracker', () => {
    const makeTracker = (userId: number, hasTimeOffset = false) => new ScheduleChangeTracker({
        currentTime: zdt('2026-06-12T15:00:00'), event: kEvent, hasTimeOffset, user: { id: userId },
    });

    beforeEach(() => {
        afterCallbacks.length = 0;
        vi.resetAllMocks();
        Cache.getInstance('ScheduleChangeHistory').clear();
    });

    it('silently initialises watermark on first visit without loading logs', async () => {
        mockReadUserSetting.mockResolvedValue(undefined);
        expect(await makeTracker(5).getUnseenChanges()).toBeUndefined();
        await afterCallbacks[0]();
        expect(mockWriteUserSetting).toHaveBeenCalledWith(5, 'user-schedule-changes-seen-ms', expect.any(Number));
        expect(mockLoadInputs).not.toHaveBeenCalled();
    });

    it('filters out ended shifts and formats ranges with an en-dash', async () => {
        mockReadUserSetting.mockResolvedValue(zdt('2026-06-12T13:00:00').epochMilliseconds);
        mockLoadInputs.mockResolvedValue(sampleInputs());
        expect(await makeTracker(5).getUnseenChanges()).toEqual({
            changes: [ { kind: 'added', scheduleId: 11, shiftName: 'Badge Check', time: 'Saturday 13:00–15:00' } ],
            sinceLabel: 'Friday 13:00',
        });
    });

    it('isolates dry-run acknowledgements from persisted user settings', async () => {
        mockLoadInputs.mockResolvedValue(sampleInputs());
        const tracker = makeTracker(42, /* hasTimeOffset= */ true);
        await tracker.acknowledge();
        expect(mockWriteUserSetting).not.toHaveBeenCalled();
        expect(await tracker.getUnseenChanges()).toBeUndefined();
    });
});
