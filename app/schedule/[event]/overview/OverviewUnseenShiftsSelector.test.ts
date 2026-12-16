// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { VolunteerAccess } from '../lib/access/VolunteerAccess';
import { buildTestEventState, ms } from '@lib/test/eventState';
import { selectOverviewUnseenShifts } from './OverviewUnseenShiftsSelector';

const kMinuteMs = 60 * 1000;
const kHourMs = 60 * kMinuteMs;
const kNowMs = ms('2026-06-13T12:00:00+02:00');

function assignment(id: number, shiftId: number, userId: number, startM: number, endM = 120) {
    return {
        id,
        shiftId,
        userId,
        startMs: kNowMs + startM * kMinuteMs,
        endMs: kNowMs + endM * kMinuteMs,
    };
}

function buildState() {
    return buildTestEventState({
        teams: [
            { id: 1, slug: 'stewards', name: 'Stewards',
                colourLight: '#2e7d32', colourDark: '#81c784' },
            { id: 2, slug: 'hosts', name: 'Hosts',
                colourLight: '#1565c0', colourDark: '#64b5f6' },
        ],
        shifts: [
            { id: 10, teamId: 1, name: 'Main Stage Entrance', countsContribution: true },
            { id: 11, teamId: 1, name: 'Dinner Break', countsContribution: false },
            { id: 12, teamId: 2, name: 'Info Desk', countsContribution: true },
        ],
        assignments: [
            assignment(1, 10, 2, 25),   // Emma: unseen, in 25m -> flagged
            assignment(2, 10, 3, 12),   // Lucas: seen 26h ago, in 12m -> flagged
            assignment(3, 10, 4, 10),   // Sophie: seen 2h ago, in 10m -> excluded
            assignment(4, 10, 5, 35),   // Noah: unseen, in 35m (> 30m) -> excluded
            assignment(5, 11, 6, 10),   // Mila: non-contribution -> excluded
            assignment(6, 12, 7, 10),   // Liam: Hosts (not lead team) -> excluded
        ],
        volunteers: [
            { id: 2, name: 'Emma Jansen', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 3, name: 'Lucas Vermeer', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 4, name: 'Sophie de Vries', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 5, name: 'Noah Bakker', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 6, name: 'Mila Visser', participations: [ { teamId: 1, roleId: 1 } ] },
            { id: 7, name: 'Liam Smit', participations: [ { teamId: 2, roleId: 1 } ] },
        ],
    });
}

describe('selectOverviewUnseenShifts', () => {
    it('returns undefined for non-leads or when threshold is disabled (0)', () => {
        const eventState = buildState();
        const leadAccess = new VolunteerAccess(eventState, 1, new AccessControl({
            grants: [ { permission: 'volunteers.participation:read', event: '2026', team: 'stewards' } ],
        }), '2026');
        const noLeadAccess = new VolunteerAccess(eventState, 1, new AccessControl({}), '2026');

        expect(selectOverviewUnseenShifts({
            eventState, lastSeenByUser: new Map(), nowMs: kNowMs,
            thresholdHours: 24, viewerUserId: 1, volunteers: noLeadAccess,
        })).toBeUndefined();

        expect(selectOverviewUnseenShifts({
            eventState, lastSeenByUser: new Map(), nowMs: kNowMs,
            thresholdHours: 0, viewerUserId: 1, volunteers: leadAccess,
        })).toBeUndefined();
    });

    it('flags only unseen volunteers with contribution shifts within 30 minutes in lead teams', () => {
        const eventState = buildState();
        const volunteers = new VolunteerAccess(eventState, 1, new AccessControl({
            grants: [ { permission: 'volunteers.participation:read', event: '2026', team: 'stewards' } ],
        }), '2026');

        const result = selectOverviewUnseenShifts({
            eventState,
            lastSeenByUser: new Map([
                [ 3, kNowMs - 26 * kHourMs ],
                [ 4, kNowMs - 2 * kHourMs ],
            ]),
            nowMs: kNowMs,
            thresholdHours: 24,
            viewerUserId: 1,
            volunteers,
        });

        expect(result?.volunteers.map(v => ({
            firstName: v.firstName,
            minutesUntil: v.minutesUntil,
            shiftName: v.shiftName,
        }))).toEqual([
            { firstName: 'Emma', minutesUntil: 25, shiftName: 'Main Stage Entrance' },
            { firstName: 'Lucas', minutesUntil: 12, shiftName: 'Main Stage Entrance' },
        ]);
        expect(result?.teams).toEqual([
            {
                colourDark: '#81c784',
                colourLight: '#2e7d32',
                count: 2,
                name: 'Stewards',
                slug: 'stewards',
            },
        ]);
    });
});
