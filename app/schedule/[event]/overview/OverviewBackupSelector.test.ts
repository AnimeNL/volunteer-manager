// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { OverviewBackupSelector } from './OverviewBackupSelector';
import { VolunteerAccess } from '../lib/access';
import { buildTestEventState, ms } from '@lib/test/eventState';

describe('OverviewBackupSelector', () => {
    const kNow = Temporal.ZonedDateTime.from('2026-06-13T12:00:00+02:00[Europe/Amsterdam]');
    const kLeadAccess = new AccessControl({
        grants: [
            { permission: 'volunteers.participation:read', event: '2026', team: '*' },
        ],
    });

    it('returns active backup volunteers and upcoming wave when both exist', () => {
        const eventState = buildTestEventState({
            teams: [ { id: 1, slug: 'stewards', name: 'Stewards', enableDutyBook: false } ],
            shifts: [ { id: 10, teamId: 1, name: 'Backup', categoryName: 'Backup' } ],
            volunteers: [
                { id: 1, name: 'Alice', participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 2, name: 'Bob', participations: [ { teamId: 1, roleId: 1 } ] },
            ],
            assignments: [
                {
                    id: 100,
                    shiftId: 10,
                    userId: 1,
                    startMs: ms('2026-06-13T11:00:00+02:00'),
                    endMs: ms('2026-06-13T13:00:00+02:00'),
                },
                {
                    id: 101,
                    shiftId: 10,
                    userId: 2,
                    startMs: ms('2026-06-13T12:30:00+02:00'),
                    endMs: ms('2026-06-13T14:00:00+02:00'),
                },
            ],
        });

        const result = new OverviewBackupSelector({
            currentTime: kNow,
            eventState,
            volunteers: new VolunteerAccess(eventState, 99, kLeadAccess, '2026'),
        }).select();

        expect(result?.active.map(v => v.name)).toEqual([ 'Alice' ]);
        expect(result?.upcoming.map(v => v.name)).toEqual([ 'Bob' ]);
        expect(result?.teams).toHaveLength(1);
    });

    it('returns upcoming backup volunteers even when nobody is currently on backup', () => {
        const eventState = buildTestEventState({
            teams: [ { id: 1, slug: 'stewards', name: 'Stewards', enableDutyBook: false } ],
            shifts: [ { id: 10, teamId: 1, name: 'Backup', categoryName: 'Backup' } ],
            volunteers: [
                { id: 2, name: 'Bob', participations: [ { teamId: 1, roleId: 1 } ] },
            ],
            assignments: [
                {
                    id: 101,
                    shiftId: 10,
                    userId: 2,
                    startMs: ms('2026-06-13T12:45:00+02:00'),
                    endMs: ms('2026-06-13T14:00:00+02:00'),
                },
            ],
        });

        const result = new OverviewBackupSelector({
            currentTime: kNow,
            eventState,
            volunteers: new VolunteerAccess(eventState, 99, kLeadAccess, '2026'),
        }).select();

        expect(result?.active).toEqual([]);
        expect(result?.upcoming.map(v => v.name)).toEqual([ 'Bob' ]);
        expect(result?.teams.map(t => [ t.slug, t.count ])).toEqual([ [ 'stewards', 1 ] ]);
    });

    it('returns undefined when neither active nor upcoming backup shifts exist', () => {
        const eventState = buildTestEventState({
            teams: [ { id: 1, slug: 'stewards', name: 'Stewards', enableDutyBook: false } ],
            shifts: [ { id: 10, teamId: 1, name: 'Backup', categoryName: 'Backup' } ],
            volunteers: [
                { id: 2, name: 'Bob', participations: [ { teamId: 1, roleId: 1 } ] },
            ],
            assignments: [
                {
                    id: 101,
                    shiftId: 10,
                    userId: 2,
                    startMs: ms('2026-06-13T14:00:00+02:00'),
                    endMs: ms('2026-06-13T15:00:00+02:00'),
                },
            ],
        });

        const result = new OverviewBackupSelector({
            currentTime: kNow,
            eventState,
            volunteers: new VolunteerAccess(eventState, 99, kLeadAccess, '2026'),
        }).select();

        expect(result).toBeUndefined();
    });
});
