// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ScheduleAccessContext } from '../../lib/access';
import { AccessControl } from '@lib/auth/access';
import { VolunteerAccess } from '../../lib/access/VolunteerAccess';
import { buildTestEvent, buildTestEventState, ms, zdt } from '@lib/test/eventState';
import { getBackupOffersData } from './backupOffersData';

const kHourMs = 3_600_000;
const kSat = (time: string) => ms(`2026-06-06T${time}:00+02:00`);

function buildTestContext(params?: {
    assignments?: { endMs: number; id: number; shiftId: number; startMs: number; userId: number }[];
    currentTime?: string;
    endTime?: string;
    startTime?: string;
}): ScheduleAccessContext {
    const startTime = zdt(params?.startTime ?? '2026-06-06T09:00:00+02:00');
    const endTime = zdt(params?.endTime ?? '2026-06-06T15:00:00+02:00');
    const currentTime = zdt(params?.currentTime ?? '2026-06-06T08:30:00+02:00');
    const event = buildTestEvent({ id: 1, startTime, endTime });

    const eventState = buildTestEventState({
        event,
        shifts: [
            { id: 100, teamId: 1, categoryName: 'Backup', name: 'Backup' },
            { id: 101, teamId: 1, categoryName: 'Steward', name: 'Main Stage' },
        ],
        assignments: (params?.assignments ?? []).map(a => ({ ...a, available: false })),
        teams: [ { id: 1, slug: 'stewards', name: 'Stewards', enableDutyBook: true } ],
        volunteers: [
            { id: 10, name: 'You', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 11, name: 'A', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 12, name: 'B', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 13, name: 'C', participations: [ { teamId: 1, roleId: 1 } ] },
        ],
        boundaryHours: { beforeStart: 2, afterEnd: 2 },
    });

    const access = new AccessControl({});
    return {
        access,
        currentTime,
        event,
        events: new Map(),
        eventState,
        hasTimeOffset: false,
        timeOffsetSource: 'none',
        user: { id: 10, firstName: 'You', name: 'You' } as ScheduleAccessContext['user'],
        volunteers: new VolunteerAccess(eventState, 10, access, '2026'),
    };
}

describe('backupOffersData', () => {
    it('prioritises 0-backup slots, excludes >= 3 coverage, and skips clashes', () => {
        const h10 = kSat('10:00');
        const h11 = h10 + kHourMs;
        const h12 = h11 + kHourMs;
        const h13 = h12 + kHourMs;

        const context = buildTestContext({
            assignments: [
                // 09:00-10:00 has 3 backups -> excluded (>= 3)
                { id: 1, shiftId: 100, userId: 11, startMs: h10 - kHourMs, endMs: h10 },
                { id: 2, shiftId: 100, userId: 12, startMs: h10 - kHourMs, endMs: h10 },
                { id: 3, shiftId: 100, userId: 13, startMs: h10 - kHourMs, endMs: h10 },
                // 10:00-11:00 has 1 backup -> normal tile
                { id: 4, shiftId: 100, userId: 11, startMs: h10, endMs: h11 },
                // 11:00-12:00 clashes with volunteer's Main Stage shift -> excluded
                { id: 5, shiftId: 101, userId: 10, startMs: h11, endMs: h12 },
                // 12:00-13:00 has 0 backups -> ranked first with noCover: true
                // 13:00-14:00 has 2 backups -> normal tile
                { id: 6, shiftId: 100, userId: 11, startMs: h13, endMs: h13 + kHourMs },
                { id: 7, shiftId: 100, userId: 12, startMs: h13, endMs: h13 + kHourMs },
            ],
        });

        const data = getBackupOffersData(context, { dailyLimit: 2 });
        expect(data?.teams).toHaveLength(1);
        expect(data?.teams[0].slots.map(s => ({
            day: s.dayLabel,
            noCover: s.noCover,
            period: s.periodLabel,
            time: s.timeLabel,
        }))).toEqual([
            { day: 'Saturday', noCover: true, period: 'Afternoon', time: '12:00–13:00' },
            { day: 'Saturday', noCover: true, period: 'Afternoon', time: '14:00–15:00' },
            { day: 'Saturday', noCover: false, period: 'Morning', time: '10:00–11:00' },
            { day: 'Saturday', noCover: false, period: 'Afternoon', time: '13:00–14:00' },
        ]);
    });

    it('reports limit-reached when all candidate days hit the daily cap', () => {
        const context = buildTestContext({
            assignments: [
                { id: 1, shiftId: 100, userId: 10, startMs: kSat('10:00'), endMs: kSat('11:00') },
            ],
        });

        const data = getBackupOffersData(context, { dailyLimit: 1 });
        expect(data?.teams[0].slots).toEqual([]);
        expect(data?.teams[0].emptyReason).toBe('limit-reached');
        expect(data?.teams[0].cappedDays).toEqual([ 'Saturday' ]);
    });

    it('reports all-clash when under-covered slots overlap volunteer shifts', () => {
        const context = buildTestContext({
            assignments: [
                { id: 1, shiftId: 101, userId: 10, startMs: kSat('09:00'), endMs: kSat('15:00') },
            ],
        });

        const data = getBackupOffersData(context, { dailyLimit: 2 });
        expect(data?.teams[0].slots).toEqual([]);
        expect(data?.teams[0].emptyReason).toBe('all-clash');
    });

    it('reports well-covered when every window has >= 3 backup volunteers', () => {
        const startMs = kSat('09:00');
        const endMs = kSat('15:00');
        const context = buildTestContext({
            assignments: [
                { id: 1, shiftId: 100, userId: 11, startMs, endMs },
                { id: 2, shiftId: 100, userId: 12, startMs, endMs },
                { id: 3, shiftId: 100, userId: 13, startMs, endMs },
            ],
        });

        const data = getBackupOffersData(context, { dailyLimit: 2 });
        expect(data?.teams[0].slots).toEqual([]);
        expect(data?.teams[0].emptyReason).toBe('well-covered');
    });

    it('excludes overnight closed hours (02:00–08:00) from suggested slots', () => {
        const context = buildTestContext({
            currentTime: '2026-06-07T00:30:00+02:00',
            startTime: '2026-06-07T01:00:00+02:00',
            endTime: '2026-06-07T09:00:00+02:00',
        });

        const data = getBackupOffersData(context, { dailyLimit: 2 });
        expect(data?.teams[0].slots.map(s => ({
            day: s.dayLabel,
            period: s.periodLabel,
            time: s.timeLabel,
        }))).toEqual([
            { day: 'Saturday', period: 'Night', time: '01:00–02:00' },
            { day: 'Sunday', period: 'Morning', time: '08:00–09:00' },
        ]);
    });
});
