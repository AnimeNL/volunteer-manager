// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShiftAssignment } from '@lib/event';
import type { ScheduleAccessContext } from '../../lib/access';
import { AccessControl } from '@lib/auth/access';
import { OpenShiftSelector } from './OpenShiftSelector';
import { VolunteerAccess } from '../../lib/access/VolunteerAccess';
import { buildTestEvent, buildTestEventState, ms, zdt } from '@lib/test/eventState';

const kHourMs = 3_600_000;
const kSat = (time: string) => ms(`2026-06-06T${time}:00+02:00`);

const kAssignments: EventShiftAssignment[] = [
    { id: 1, shiftId: 10, userId: 42, teamId: 1, startMs: 14_000, endMs: 16_000 },
    { id: 2, shiftId: 11, userId: 42, teamId: 1, startMs: 18_000, endMs: 20_000 },
];

function buildBackupTestContext(params?: {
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

describe('OpenShiftSelector', () => {
    it('detects overlapping intervals and ignores adjacent back-to-back shifts', () => {
        expect(OpenShiftSelector.findClashingAssignment(
            { startMs: 12_000, endMs: 14_000 }, kAssignments)).toBeUndefined();
        expect(OpenShiftSelector.findClashingAssignment(
            { startMs: 16_000, endMs: 18_000 }, kAssignments)).toBeUndefined();
        expect(OpenShiftSelector.findClashingAssignment(
            { startMs: 15_000, endMs: 17_000 }, kAssignments)?.id).toBe(1);
        expect(OpenShiftSelector.findClashingAssignment(
            { startMs: 18_500, endMs: 19_500 }, kAssignments)?.id).toBe(2);
        expect(OpenShiftSelector.findClashingAssignment(
            { startMs: 20_500, endMs: 22_000 }, kAssignments)).toBeUndefined();
    });

    it('includes the volunteer’s own offered shifts without self-clashing', () => {
        const eventState = buildTestEventState({
            event: {
                id: 15,
                startTime: zdt('2026-04-17T12:00:00+02:00'),
                endTime: zdt('2026-04-19T18:00:00+02:00'),
            },
            teams: [ { id: 2, slug: 'stewards', name: 'Stewards', enableDutyBook: true } ],
            shifts: [
                { id: 100, teamId: 2, categoryName: 'Steward', name: 'Heat Blasters' },
                { id: 101, teamId: 2, categoryName: 'Steward', name: 'Entrance Patrol' },
            ],
            assignments: [
                {
                    id: 501, shiftId: 100, userId: 1, available: true,
                    startMs: ms('2026-04-18T18:00:00+02:00'),
                    endMs: ms('2026-04-18T21:30:00+02:00'),
                },
                {
                    id: 502, shiftId: 101, userId: 99, available: true,
                    startMs: ms('2026-04-18T19:00:00+02:00'),
                    endMs: ms('2026-04-18T21:00:00+02:00'),
                },
            ],
            volunteers: [
                { id: 1, name: 'Peter Beverloo', participations: [ { teamId: 2, roleId: 1 } ] },
                { id: 99, name: 'Other Volunteer', participations: [ { teamId: 2, roleId: 1 } ] },
            ],
            boundaryHours: { beforeStart: 2, afterEnd: 2 },
        });

        const context = {
            currentTime: zdt('2026-04-18T12:00:00+02:00'),
            eventState,
            user: { id: 1 },
        } as unknown as ScheduleAccessContext;

        const days = new OpenShiftSelector(context).selectOpenShifts();
        expect(days).toHaveLength(1);
        expect(days[0].entries).toHaveLength(2);

        const [ ownOffer, otherOffer ] = days[0].entries;
        expect(ownOffer).toMatchObject({ id: 501, title: 'Heat Blasters', isOwnOffer: true });
        expect(ownOffer.clash).toBeUndefined();
        expect(otherOffer).toMatchObject({ id: 502, title: 'Entrance Patrol', isOwnOffer: false });
        expect(otherOffer.clash?.title).toBe('Heat Blasters');
    });

    it('counts only claimable open shifts, excluding own offers and overlapping shifts', () => {
        const eventState = buildTestEventState({
            event: {
                id: 15,
                startTime: zdt('2026-04-17T12:00:00+02:00'),
                endTime: zdt('2026-04-19T18:00:00+02:00'),
            },
            teams: [ { id: 2, slug: 'stewards', name: 'Stewards', enableDutyBook: true } ],
            shifts: [
                { id: 100, teamId: 2, categoryName: 'Steward', name: 'Own Offer' },
                { id: 101, teamId: 2, categoryName: 'Steward', name: 'Overlapping' },
                { id: 102, teamId: 2, categoryName: 'Steward', name: 'Adjacent' },
                { id: 103, teamId: 2, categoryName: 'Steward', name: 'Free Later' },
            ],
            assignments: [
                {
                    id: 601, shiftId: 100, userId: 1, available: true,
                    startMs: ms('2026-04-18T14:00:00+02:00'),
                    endMs: ms('2026-04-18T16:00:00+02:00'),
                },
                {
                    id: 602, shiftId: 101, userId: 99, available: true,
                    startMs: ms('2026-04-18T15:00:00+02:00'),
                    endMs: ms('2026-04-18T17:00:00+02:00'),
                },
                {
                    id: 603, shiftId: 102, userId: 99, available: true,
                    startMs: ms('2026-04-18T16:00:00+02:00'),
                    endMs: ms('2026-04-18T18:00:00+02:00'),
                },
                {
                    id: 604, shiftId: 103, userId: 99, available: true,
                    startMs: ms('2026-04-18T19:00:00+02:00'),
                    endMs: ms('2026-04-18T21:00:00+02:00'),
                },
            ],
            volunteers: [
                { id: 1, name: 'You', participations: [ { teamId: 2, roleId: 1 } ] },
                { id: 99, name: 'Other', participations: [ { teamId: 2, roleId: 1 } ] },
            ],
            boundaryHours: { beforeStart: 2, afterEnd: 2 },
        });

        const context = {
            currentTime: zdt('2026-04-18T12:00:00+02:00'),
            eventState,
            user: { id: 1 },
        } as unknown as ScheduleAccessContext;

        expect(new OpenShiftSelector(context).countOpenShifts()).toBe(2);
    });

    it('prioritises 0-backup slots, excludes >= 3 coverage, and skips clashes', () => {
        const h10 = kSat('10:00');
        const h11 = h10 + kHourMs;
        const h12 = h11 + kHourMs;
        const h13 = h12 + kHourMs;

        const context = buildBackupTestContext({
            assignments: [
                { id: 1, shiftId: 100, userId: 11, startMs: h10 - kHourMs, endMs: h10 },
                { id: 2, shiftId: 100, userId: 12, startMs: h10 - kHourMs, endMs: h10 },
                { id: 3, shiftId: 100, userId: 13, startMs: h10 - kHourMs, endMs: h10 },
                { id: 4, shiftId: 100, userId: 11, startMs: h10, endMs: h11 },
                { id: 5, shiftId: 101, userId: 10, startMs: h11, endMs: h12 },
                { id: 6, shiftId: 100, userId: 11, startMs: h13, endMs: h13 + kHourMs },
                { id: 7, shiftId: 100, userId: 12, startMs: h13, endMs: h13 + kHourMs },
            ],
        });

        const data = new OpenShiftSelector(context).selectBackupOffers({ dailyLimit: 2 });
        expect(data?.teams).toHaveLength(1);
        expect(data?.teams[0].defaultStartMs).toBe(h12);
        expect(data?.teams[0].dayGroups.map(group => ({
            day: group.dayLabel,
            slots: group.slots.map(s => ({
                noCover: s.noCover,
                period: s.periodLabel,
                time: s.timeLabel,
            })),
        }))).toEqual([
            {
                day: 'Saturday',
                slots: [
                    { noCover: false, period: 'Morning', time: '10:00–11:00' },
                    { noCover: true, period: 'Afternoon', time: '12:00–13:00' },
                    { noCover: false, period: 'Afternoon', time: '13:00–14:00' },
                    { noCover: true, period: 'Afternoon', time: '14:00–15:00' },
                ],
            },
        ]);
    });

    it('reports limit-reached when all candidate days hit the daily cap', () => {
        const context = buildBackupTestContext({
            assignments: [
                { id: 1, shiftId: 100, userId: 10, startMs: kSat('10:00'), endMs: kSat('11:00') },
            ],
        });

        const data = new OpenShiftSelector(context).selectBackupOffers({ dailyLimit: 1 });
        expect(data?.teams[0].dayGroups).toEqual([]);
        expect(data?.teams[0].defaultStartMs).toBeUndefined();
        expect(data?.teams[0].emptyReason).toBe('limit-reached');
        expect(data?.teams[0].cappedDays).toEqual([ 'Saturday' ]);
    });

    it('reports all-clash when under-covered slots overlap volunteer shifts', () => {
        const context = buildBackupTestContext({
            assignments: [
                { id: 1, shiftId: 101, userId: 10, startMs: kSat('09:00'), endMs: kSat('15:00') },
            ],
        });

        const data = new OpenShiftSelector(context).selectBackupOffers({ dailyLimit: 2 });
        expect(data?.teams[0].dayGroups).toEqual([]);
        expect(data?.teams[0].defaultStartMs).toBeUndefined();
        expect(data?.teams[0].emptyReason).toBe('all-clash');
    });

    it('reports well-covered when every window has >= 3 backup volunteers', () => {
        const startMs = kSat('09:00');
        const endMs = kSat('15:00');
        const context = buildBackupTestContext({
            assignments: [
                { id: 1, shiftId: 100, userId: 11, startMs, endMs },
                { id: 2, shiftId: 100, userId: 12, startMs, endMs },
                { id: 3, shiftId: 100, userId: 13, startMs, endMs },
            ],
        });

        const data = new OpenShiftSelector(context).selectBackupOffers({ dailyLimit: 2 });
        expect(data?.teams[0].dayGroups).toEqual([]);
        expect(data?.teams[0].defaultStartMs).toBeUndefined();
        expect(data?.teams[0].emptyReason).toBe('well-covered');
    });

    it('aligns suggested backup slots to whole hours when the event does not start on the hour',
        () => {
            const context = buildBackupTestContext({
                currentTime: '2026-06-06T08:30:00+02:00',
                startTime: '2026-06-06T09:30:00+02:00',
                endTime: '2026-06-06T12:00:00+02:00',
            });

            const data = new OpenShiftSelector(context).selectBackupOffers({ dailyLimit: 2 });
            const slots = data?.teams[0].dayGroups[0].slots ?? [];
            expect(slots.map(slot => slot.timeLabel)).toEqual([ '10:00–11:00', '11:00–12:00' ]);
            for (const slot of slots)
                expect(slot.startMs % kHourMs).toBe(0);
        });

    it('excludes overnight closed hours (02:00–08:00) from suggested slots', () => {
        const context = buildBackupTestContext({
            currentTime: '2026-06-07T00:30:00+02:00',
            startTime: '2026-06-07T01:00:00+02:00',
            endTime: '2026-06-07T09:00:00+02:00',
        });

        const data = new OpenShiftSelector(context).selectBackupOffers({ dailyLimit: 2 });
        expect(data?.teams[0].dayGroups.map(group => ({
            day: group.dayLabel,
            slots: group.slots.map(s => ({
                period: s.periodLabel,
                time: s.timeLabel,
            })),
        }))).toEqual([
            {
                day: 'Saturday',
                slots: [ { period: 'Night', time: '01:00–02:00' } ],
            },
            {
                day: 'Sunday',
                slots: [ { period: 'Morning', time: '08:00–09:00' } ],
            },
        ]);
    });
});
