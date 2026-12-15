// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache';
import type { ScheduleAccessContext } from '../../lib/access';
import { AccessControl } from '@lib/auth/access';
import { EventState } from '@lib/event/EventState';
import { ProgramIndex } from '@lib/event/ProgramIndex';
import { ShiftIndex } from '@lib/event/ShiftIndex';
import { VolunteerAccess } from '../../lib/access/VolunteerAccess';
import { VolunteerIndex } from '@lib/event/VolunteerIndex';
import { getBackupOffersData } from './backupOffersData';

function buildTestContext(params?: {
    assignments?: { endMs: number; id: number; shiftId: number; startMs: number; userId: number }[];
    currentTime?: string;
    endTime?: string;
    startTime?: string;
}): ScheduleAccessContext {
    const startTime = Temporal.ZonedDateTime.from(
        params?.startTime ?? '2026-06-06T09:00:00+02:00[Europe/Amsterdam]');
    const endTime = Temporal.ZonedDateTime.from(
        params?.endTime ?? '2026-06-06T15:00:00+02:00[Europe/Amsterdam]');
    const currentTime = Temporal.ZonedDateTime.from(
        params?.currentTime ?? '2026-06-06T08:30:00+02:00[Europe/Amsterdam]');

    const teams = [
        {
            id: 1,
            slug: 'stewards',
            name: 'Stewards',
            title: 'Stewards',
            colourLight: '#3b82f6',
            colourDark: '#60a5fa',
            enableDutyBook: true,
            enableScheduling: true,
        },
    ];

    const roles = [{ id: 1, name: 'Volunteer', order: 1, isLeader: false }];
    const program = new ProgramIndex({
        areas: [],
        locations: [],
        activities: [],
        timeslots: [],
    });

    const shifts = new ShiftIndex(
        {
            shifts: [
                {
                    id: 100,
                    teamId: 1,
                    categoryId: 1,
                    categoryName: 'Backup',
                    countsContribution: true,
                    name: 'Backup',
                    excitement: 1,
                },
                {
                    id: 101,
                    teamId: 1,
                    categoryId: 1,
                    categoryName: 'Steward',
                    countsContribution: true,
                    name: 'Main Stage',
                    excitement: 1,
                },
            ],
        },
        {
            assignments: (params?.assignments ?? []).map(assignment => ({
                ...assignment,
                available: false,
            })),
        },
        program);

    const kAvailability = { exceptions: [], requestedTimeslotIds: [] };
    const volunteers = new VolunteerIndex(
        { teams, roles, teamVisibility: new Map() },
        {
            volunteers: [
                {
                    id: 10,
                    name: 'You',
                    firstName: 'You',
                    availability: kAvailability,
                    participations: [{ teamId: 1, roleId: 1 }],
                },
                {
                    id: 11,
                    name: 'A',
                    firstName: 'A',
                    availability: kAvailability,
                    participations: [{ teamId: 1, roleId: 1 }],
                },
                {
                    id: 12,
                    name: 'B',
                    firstName: 'B',
                    availability: kAvailability,
                    participations: [{ teamId: 1, roleId: 1 }],
                },
                {
                    id: 13,
                    name: 'C',
                    firstName: 'C',
                    availability: kAvailability,
                    participations: [{ teamId: 1, roleId: 1 }],
                },
            ],
        },
        {
            startTime,
            endTime,
            timeZone: 'Europe/Amsterdam',
            boundaryHours: { beforeStart: 2, afterEnd: 2 },
        },
        program,
        shifts);

    const eventState = new EventState({
        eventId: 1,
        eventSlug: '2026',
        timeZone: 'Europe/Amsterdam',
        program,
        shifts,
        volunteers,
    });

    const event = {
        id: 1,
        slug: '2026',
        name: 'AnimeCon 2026',
        shortName: 'AnimeCon 2026',
        startTime,
        endTime,
        timeZone: 'Europe/Amsterdam',
    } as CachedEvent;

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
        const h10 = Temporal.ZonedDateTime.from('2026-06-06T10:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const h11 = h10 + 3_600_000;
        const h12 = h11 + 3_600_000;
        const h13 = h12 + 3_600_000;

        const context = buildTestContext({
            assignments: [
                // 09:00-10:00 has 3 backups -> excluded (>= 3)
                { id: 1, shiftId: 100, userId: 11, startMs: h10 - 3_600_000, endMs: h10 },
                { id: 2, shiftId: 100, userId: 12, startMs: h10 - 3_600_000, endMs: h10 },
                { id: 3, shiftId: 100, userId: 13, startMs: h10 - 3_600_000, endMs: h10 },
                // 10:00-11:00 has 1 backup -> normal tile
                { id: 4, shiftId: 100, userId: 11, startMs: h10, endMs: h11 },
                // 11:00-12:00 clashes with volunteer's Main Stage shift -> excluded
                { id: 5, shiftId: 101, userId: 10, startMs: h11, endMs: h12 },
                // 12:00-13:00 has 0 backups -> ranked first with noCover: true
                // 13:00-14:00 has 2 backups -> normal tile
                { id: 6, shiftId: 100, userId: 11, startMs: h13, endMs: h13 + 3_600_000 },
                { id: 7, shiftId: 100, userId: 12, startMs: h13, endMs: h13 + 3_600_000 },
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
        const h10 = Temporal.ZonedDateTime.from('2026-06-06T10:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const context = buildTestContext({
            assignments: [
                { id: 1, shiftId: 100, userId: 10, startMs: h10, endMs: h10 + 3_600_000 },
            ],
        });

        const data = getBackupOffersData(context, { dailyLimit: 1 });
        expect(data?.teams[0].slots).toEqual([]);
        expect(data?.teams[0].emptyReason).toBe('limit-reached');
        expect(data?.teams[0].cappedDays).toEqual([ 'Saturday' ]);
    });

    it('reports all-clash when under-covered slots overlap volunteer shifts', () => {
        const startMs = Temporal.ZonedDateTime.from('2026-06-06T09:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const endMs = Temporal.ZonedDateTime.from('2026-06-06T15:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;

        const context = buildTestContext({
            assignments: [{ id: 1, shiftId: 101, userId: 10, startMs, endMs }],
        });

        const data = getBackupOffersData(context, { dailyLimit: 2 });
        expect(data?.teams[0].slots).toEqual([]);
        expect(data?.teams[0].emptyReason).toBe('all-clash');
    });

    it('reports well-covered when every window has >= 3 backup volunteers', () => {
        const startMs = Temporal.ZonedDateTime.from('2026-06-06T09:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const endMs = Temporal.ZonedDateTime.from('2026-06-06T15:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;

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
            currentTime: '2026-06-07T00:30:00+02:00[Europe/Amsterdam]',
            startTime: '2026-06-07T01:00:00+02:00[Europe/Amsterdam]',
            endTime: '2026-06-07T09:00:00+02:00[Europe/Amsterdam]',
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
