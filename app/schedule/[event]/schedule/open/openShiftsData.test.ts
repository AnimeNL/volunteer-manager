// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShiftAssignment } from '@lib/event';
import type { ScheduleAccessContext } from '../../lib/access';
import { buildTestEvent, buildTestEventState, ms, zdt } from '@lib/test/eventState';
import { findClashingAssignment, getOpenShiftsData } from './openShiftsData';

const kAssignments: EventShiftAssignment[] = [
    { id: 1, shiftId: 10, userId: 42, teamId: 1, startMs: 14_000, endMs: 16_000 },
    { id: 2, shiftId: 11, userId: 42, teamId: 1, startMs: 18_000, endMs: 20_000 },
];

describe('findClashingAssignment', () => {
    it('detects overlapping intervals and ignores adjacent back-to-back shifts', () => {
        expect(findClashingAssignment({ startMs: 12_000, endMs: 14_000 }, kAssignments))
            .toBeUndefined();
        expect(findClashingAssignment({ startMs: 16_000, endMs: 18_000 }, kAssignments))
            .toBeUndefined();
        expect(findClashingAssignment({ startMs: 15_000, endMs: 17_000 }, kAssignments)?.id)
            .toBe(1);
        expect(findClashingAssignment({ startMs: 18_500, endMs: 19_500 }, kAssignments)?.id)
            .toBe(2);
        expect(findClashingAssignment({ startMs: 20_500, endMs: 22_000 }, kAssignments))
            .toBeUndefined();
    });
});

describe('getOpenShiftsData', () => {
    it('includes the volunteer’s own offered shifts without self-clashing', () => {
        const event = buildTestEvent({
            id: 15,
            startTime: zdt('2026-04-17T12:00:00+02:00'),
            endTime: zdt('2026-04-19T18:00:00+02:00'),
        });
        const eventState = buildTestEventState({
            event,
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

        const days = getOpenShiftsData(context);
        expect(days).toHaveLength(1);
        expect(days[0].entries).toHaveLength(2);

        const [ ownOffer, otherOffer ] = days[0].entries;
        expect(ownOffer).toMatchObject({ id: 501, title: 'Heat Blasters', isOwnOffer: true });
        expect(ownOffer.clash).toBeUndefined();
        expect(otherOffer).toMatchObject({ id: 502, title: 'Entrance Patrol', isOwnOffer: false });
        expect(otherOffer.clash?.title).toBe('Heat Blasters');
    });
});
