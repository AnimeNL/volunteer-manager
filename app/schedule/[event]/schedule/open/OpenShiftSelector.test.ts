// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ScheduleAccessContext } from '../../lib/access';
import { OpenShiftSelector } from './OpenShiftSelector';
import { buildTestEvent, buildTestEventState, ms, zdt } from '@lib/test/eventState';

const kHourMs = 3_600_000;
const kSat = (time: string) => ms(`2026-06-06T${time}:00+02:00`);

function buildTestContext(params?: {
    assignments?: {
        available?: boolean;
        endMs: number;
        id: number;
        shiftId: number;
        startMs: number;
        userId?: number;
    }[];
    backupDemand?: {
        endMs: number;
        startMs: number;
        volunteers: number;
    }[];
    currentTime?: string;
    endTime?: string;
    startTime?: string;
}): ConstructorParameters<typeof OpenShiftSelector>[0] {
    const startTime = zdt(params?.startTime ?? '2026-06-06T09:00:00+02:00');
    const endTime = zdt(params?.endTime ?? '2026-06-06T15:00:00+02:00');
    const currentTime = zdt(params?.currentTime ?? '2026-06-06T08:30:00+02:00');
    const event = buildTestEvent({ id: 1, startTime, endTime });
    const backupDemand = params?.backupDemand ?? [
        {
            startMs: startTime.epochMilliseconds,
            endMs: endTime.epochMilliseconds,
            volunteers: 2,
        },
    ];

    const eventState = buildTestEventState({
        event,
        shifts: [
            { id: 100, teamId: 1, categoryName: 'Backup', name: 'Backup', demand: backupDemand },
            { id: 101, teamId: 1, categoryName: 'Steward', name: 'Main Stage' },
            { id: 102, teamId: 1, categoryName: 'Steward', name: 'Entrance Patrol' },
            { id: 103, teamId: 1, categoryName: 'Steward', name: 'Free Later' },
        ],
        assignments: (params?.assignments ?? []).map(a => ({ available: false, ...a })),
        teams: [ { id: 1, slug: 'stewards', name: 'Stewards', enableDutyBook: true } ],
        volunteers: [
            { id: 10, name: 'You', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 11, name: 'A', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 12, name: 'B', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 13, name: 'C', participations: [ { teamId: 1, roleId: 1 } ] },
        ],
        boundaryHours: { beforeStart: 2, afterEnd: 2 },
    });

    return {
        currentTime,
        event,
        eventState,
        user: { id: 10, firstName: 'You', name: 'You' } as ScheduleAccessContext['user'],
    };
}

describe('OpenShiftSelector', () => {
    it('includes own offers without self-clashing and counts only claimable shifts', () => {
        const selector = new OpenShiftSelector(buildTestContext({
            assignments: [
                { id: 501, shiftId: 101, userId: 10, available: true,
                    startMs: kSat('10:00'), endMs: kSat('12:00') },
                { id: 502, shiftId: 102, userId: 11, available: true,
                    startMs: kSat('11:00'), endMs: kSat('13:00') },
                { id: 503, shiftId: 102, userId: 11, available: true,
                    startMs: kSat('12:00'), endMs: kSat('13:30') },
                { id: 504, shiftId: 103, userId: 11, available: true,
                    startMs: kSat('13:30'), endMs: kSat('14:30') },
            ],
        }));

        const days = selector.selectOpenShifts();
        expect(days).toHaveLength(1);
        expect(days[0].entries).toHaveLength(4);

        const [ ownOffer, overlapping, adjacent, freeLater ] = days[0].entries;
        expect(ownOffer).toMatchObject({ id: 501, isOwnOffer: true, clash: undefined });
        expect(overlapping).toMatchObject({ id: 502, isOwnOffer: false });
        expect(overlapping.clash?.title).toBe('Main Stage');
        expect(adjacent.clash).toBeUndefined();
        expect(freeLater.clash).toBeUndefined();
        expect(selector.countOpenShifts()).toBe(2);
    });

    it('prioritises 0-backup slots, excludes >= demanded coverage, and skips clashes', () => {
        const h10 = kSat('10:00');
        const h11 = h10 + kHourMs;
        const h12 = h11 + kHourMs;
        const h13 = h12 + kHourMs;

        const data = new OpenShiftSelector(buildTestContext({
            backupDemand: [
                { startMs: kSat('09:00'), endMs: kSat('15:00'), volunteers: 3 },
            ],
            assignments: [
                { id: 1, shiftId: 100, userId: 11, startMs: h10 - kHourMs, endMs: h10 },
                { id: 2, shiftId: 100, userId: 12, startMs: h10 - kHourMs, endMs: h10 },
                { id: 3, shiftId: 100, userId: 13, startMs: h10 - kHourMs, endMs: h10 },
                { id: 4, shiftId: 100, userId: 11, startMs: h10, endMs: h11 },
                { id: 5, shiftId: 101, userId: 10, startMs: h11, endMs: h12 },
                { id: 6, shiftId: 100, userId: 11, startMs: h13, endMs: h13 + kHourMs },
                { id: 7, shiftId: 100, userId: 12, startMs: h13, endMs: h13 + kHourMs },
            ],
        })).selectBackupOffers({ dailyLimit: 2 });

        expect(data?.teams).toHaveLength(1);
        expect(data?.teams[0].dayGroups.map(group => ({
            day: group.dayLabel,
            slots: group.slots.map(s => ({
                noCover: s.noCover,
                time: s.timeLabel,
            })),
        }))).toEqual([
            {
                day: 'Saturday, 6 June',
                slots: [
                    { noCover: false, time: '10:00–11:00' },
                    { noCover: true, time: '12:00–13:00' },
                    { noCover: false, time: '13:00–14:00' },
                    { noCover: true, time: '14:00–15:00' },
                ],
            },
        ]);
    });

    it('reports distinct empty reasons for limit-reached, all-clash, and well-covered states',
        () =>
    {
        const limitData = new OpenShiftSelector(buildTestContext({
            assignments: [
                { id: 1, shiftId: 100, userId: 10, startMs: kSat('10:00'), endMs: kSat('11:00') },
            ],
        })).selectBackupOffers({ dailyLimit: 1 });
        expect(limitData?.teams[0]).toMatchObject({
            cappedDays: [ 'Saturday' ],
            dayGroups: [],
            emptyReason: 'limit-reached',
        });

        const clashData = new OpenShiftSelector(buildTestContext({
            assignments: [
                { id: 1, shiftId: 101, userId: 10, startMs: kSat('09:00'), endMs: kSat('15:00') },
            ],
        })).selectBackupOffers({ dailyLimit: 2 });
        expect(clashData?.teams[0]).toMatchObject({
            dayGroups: [],
            emptyReason: 'all-clash',
        });

        const fullData = new OpenShiftSelector(buildTestContext({
            assignments: [
                { id: 1, shiftId: 100, userId: 11, startMs: kSat('09:00'), endMs: kSat('15:00') },
                { id: 2, shiftId: 100, userId: 12, startMs: kSat('09:00'), endMs: kSat('15:00') },
                { id: 3, shiftId: 100, userId: 13, startMs: kSat('09:00'), endMs: kSat('15:00') },
            ],
        })).selectBackupOffers({ dailyLimit: 2 });
        expect(fullData?.teams[0]).toMatchObject({
            dayGroups: [],
            emptyReason: 'well-covered',
        });
    });

    it('aligns suggested backup slots to whole hours when the event does not start on the hour',
        () => {
            const data = new OpenShiftSelector(buildTestContext({
                currentTime: '2026-06-06T08:30:00+02:00',
                startTime: '2026-06-06T09:30:00+02:00',
                endTime: '2026-06-06T12:00:00+02:00',
            })).selectBackupOffers({ dailyLimit: 2 });

            const slots = data?.teams[0].dayGroups[0].slots ?? [];
            expect(slots.map(slot => slot.timeLabel)).toEqual([ '10:00–11:00', '11:00–12:00' ]);
            for (const slot of slots)
                expect(slot.startMs % kHourMs).toBe(0);
        });

    it('excludes hours outside configured demand and omits teams with no demand', () => {
        const data = new OpenShiftSelector(buildTestContext({
            currentTime: '2026-06-06T07:30:00+02:00',
            startTime: '2026-06-06T08:00:00+02:00',
            endTime: '2026-06-06T20:00:00+02:00',
            backupDemand: [
                { startMs: kSat('09:00'), endMs: kSat('11:00'), volunteers: 2 },
            ],
        })).selectBackupOffers({ dailyLimit: 4 });

        expect(data?.teams[0].dayGroups[0].slots.map(slot => slot.timeLabel)).toEqual([
            '09:00–10:00',
            '10:00–11:00',
        ]);

        const unconfigured = new OpenShiftSelector(buildTestContext({
            backupDemand: [],
        })).selectBackupOffers({ dailyLimit: 2 });

        expect(unconfigured).toBeUndefined();
    });

    it('ranks 0 scheduled first, then largest deficit, then soonest upcoming hour', () => {
        const data = new OpenShiftSelector(buildTestContext({
            currentTime: '2026-06-06T08:30:00+02:00',
            startTime: '2026-06-06T09:00:00+02:00',
            endTime: '2026-06-06T17:00:00+02:00',
            backupDemand: [
                // 09:00–10:00: demanded 1, scheduled 0 (0-backup tier, deficit 1)
                { startMs: kSat('09:00'), endMs: kSat('10:00'), volunteers: 1 },
                // 10:00–11:00: demanded 3, scheduled 1 (partial tier, deficit 2)
                { startMs: kSat('10:00'), endMs: kSat('11:00'), volunteers: 3 },
                // 11:00–12:00: demanded 2, scheduled 1 (partial tier, deficit 1)
                { startMs: kSat('11:00'), endMs: kSat('12:00'), volunteers: 2 },
                // 12:00–13:00: demanded 3, scheduled 1 (partial tier, deficit 2)
                { startMs: kSat('12:00'), endMs: kSat('13:00'), volunteers: 3 },
                // 13:00–14:00: demanded 2, scheduled 1 (partial tier, deficit 1)
                { startMs: kSat('13:00'), endMs: kSat('14:00'), volunteers: 2 },
                // 14:00–15:00: demanded 2, scheduled 1 (partial tier, deficit 1)
                { startMs: kSat('14:00'), endMs: kSat('15:00'), volunteers: 2 },
                // 15:00–16:00: demanded 2, scheduled 0 (0-backup tier, deficit 2)
                { startMs: kSat('15:00'), endMs: kSat('16:00'), volunteers: 2 },
                // 16:00–17:00: demanded 2, scheduled 0 (0-backup tier, deficit 2)
                { startMs: kSat('16:00'), endMs: kSat('17:00'), volunteers: 2 },
            ],
            assignments: [
                { id: 1, shiftId: 100, userId: 11, startMs: kSat('10:00'), endMs: kSat('15:00') },
            ],
        })).selectBackupOffers({ dailyLimit: 4 });

        // Top 6 should include all three 0-scheduled slots (09:00, 15:00, 16:00), both deficit-2
        // partial slots (10:00, 12:00), and only the soonest deficit-1 partial slot (11:00).
        expect(data?.teams[0].dayGroups[0].slots.map(slot => ({
            noCover: slot.noCover,
            time: slot.timeLabel,
        }))).toEqual([
            { noCover: true, time: '09:00–10:00' },
            { noCover: false, time: '10:00–11:00' },
            { noCover: false, time: '11:00–12:00' },
            { noCover: false, time: '12:00–13:00' },
            { noCover: true, time: '15:00–16:00' },
            { noCover: true, time: '16:00–17:00' },
        ]);
    });

    it('skips auto-generated backup slots overlapping open backup shifts', () => {
        const data = new OpenShiftSelector(buildTestContext({
            assignments: [
                // Unassigned open backup shift at 10:00–11:00
                { id: 1, shiftId: 100, userId: undefined, available: true,
                    startMs: kSat('10:00'), endMs: kSat('11:00') },
                // Teammate-offered open backup shift at 12:00–13:00
                { id: 2, shiftId: 100, userId: 11, available: true,
                    startMs: kSat('12:00'), endMs: kSat('13:00') },
                // Viewer's own offered backup shift at 13:00–14:00 (already clashes with viewer)
                { id: 3, shiftId: 100, userId: 10, available: true,
                    startMs: kSat('13:00'), endMs: kSat('14:00') },
            ],
        })).selectBackupOffers({ dailyLimit: 2 });

        const slots = data?.teams[0].dayGroups[0].slots ?? [];
        expect(slots.map(slot => slot.timeLabel)).toEqual([
            '09:00–10:00',
            '11:00–12:00',
            '14:00–15:00',
        ]);
    });
});
