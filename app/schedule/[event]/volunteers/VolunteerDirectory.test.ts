// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { type BuildTestEventStateOptions, buildTestEvent, buildTestEventState, ms, zdt }
    from '@lib/test/eventState';
import { VolunteerAccess } from '../lib/access';
import { VolunteerDirectory } from './VolunteerDirectory';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { kActivityType } from '@lib/database';
import { kInternalActivityOffset } from '@lib/event';

const mockGetFavouritedActivityIds = vi.fn();
const mockReadSetting = vi.fn();

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
    readSettings: async (settings: string[]) => {
        const result: Record<string, unknown> = {};
        for (const setting of settings) {
            result[setting] = setting === 'schedule-shift-offer-cutoff-minutes'
                ? 30
                : await mockReadSetting(setting);
        }
        return result;
    },
}));

vi.mock('../lib/favourites', () => ({
    getFavouritedActivityIds: (...args: unknown[]) => mockGetFavouritedActivityIds(...args),
}));

const kEvent = buildTestEvent({
    startTime: zdt('2026-06-05T10:00:00+02:00'),
    endTime: zdt('2026-06-07T22:00:00+02:00'),
});

const kDefaultCurrentTime = zdt('2026-06-06T13:00:00+02:00');
const kFri = (time: string) => ms(`2026-06-05T${time}:00+02:00`);
const kSat = (time: string) => ms(`2026-06-06T${time}:00+02:00`);
const kSun = (time: string) => ms(`2026-06-07T${time}:00+02:00`);
const mkVolunteer = (id: number, name: string, teamIds: number[], firstName = name) => ({
    firstName,
    id,
    name,
    participations: teamIds.map(teamId => ({ roleId: 1, teamId })),
});
const mkAssignment = (
    id: number, shiftId: number, userId: number, startMs: number, endMs: number,
    available?: boolean) => ({ available, endMs, id, shiftId, startMs, userId });

function makeContext(
    eventStateOptions: BuildTestEventStateOptions,
    overrides?: {
        access?: AccessControl;
        currentTime?: Temporal.ZonedDateTime;
        userId?: number;
    })
{
    const eventState = buildTestEventState({ event: kEvent, ...eventStateOptions });
    const access = overrides?.access ?? new AccessControl({});
    const userId = overrides?.userId ?? 10;
    return {
        access,
        currentTime: overrides?.currentTime ?? kDefaultCurrentTime,
        event: kEvent,
        eventState,
        user: { id: userId },
        volunteers: new VolunteerAccess(eventState, userId, access, kEvent.slug),
    };
}

function buildRosterOptions(): BuildTestEventStateOptions {
    return {
        areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
        locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
        shifts: [
            { id: 50, teamId: 2, name: 'Lounge Support', locationId: 10 },
            { id: 51, teamId: 1, name: 'Backup', locationId: 10 },
            { id: 60, teamId: 3, name: 'Stewards Post', locationId: 10 },
        ],
        assignments: [
            { id: 100, shiftId: 50, userId: 10, startMs: kSat('12:00'), endMs: kSat('15:00') },
            { id: 200, shiftId: 51, userId: 20, startMs: kSat('12:00'), endMs: kSat('15:00') },
            // Multi-team volunteer active only on hidden Stewards shift:
            { id: 201, shiftId: 60, userId: 21, startMs: kSat('12:00'), endMs: kSat('15:00') },
            // Single-team Crew volunteer borrowed onto a Stewards shift:
            { id: 202, shiftId: 60, userId: 22, startMs: kSat('12:00'), endMs: kSat('15:00') },
        ],
        teams: [
            { id: 1, slug: 'crew', name: 'Crew', title: 'Crew' },
            { id: 2, slug: 'crew-care', name: 'Crew Care', title: 'Crew Care' },
            { id: 3, slug: 'stewards', name: 'Stewards', title: 'Stewards' },
            { id: 4, slug: 'empty-team', name: 'Empty Team', title: 'Empty Team' },
        ],
        teamVisibility: new Map([ [ 2, new Set([ 1, 4 ]) ] ]),
        volunteers: [
            { id: 10, name: 'John Care', firstName: 'John',
                participations: [ { teamId: 2, roleId: 1 } ] },
            { id: 20, name: 'Alice Backup', firstName: 'Alice',
                participations: [ { teamId: 1, roleId: 1 }, { teamId: 3, roleId: 2 } ] },
            { id: 21, name: 'Bob Multi', firstName: 'Bob',
                participations: [ { teamId: 1, roleId: 1 }, { teamId: 3, roleId: 1 } ] },
            { id: 22, name: 'Clara Borrowed', firstName: 'Clara',
                participations: [ { teamId: 1, roleId: 2 } ] },
            { id: 30, name: 'Steward Only', firstName: 'Steward',
                participations: [ { teamId: 3, roleId: 1 } ] },
        ],
    };
}

describe('volunteerData', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        mockGetFavouritedActivityIds.mockReset();
        mockGetFavouritedActivityIds.mockResolvedValue(new Set());
        mockReadSetting.mockReset();
        mockReadSetting.mockResolvedValue(false);
    });

    it('filters visible teams and rosters by shift access and team visibility', () => {
        const context = makeContext(buildRosterOptions());

        // Crew Care (own) and Crew (visible) appear; Stewards (hidden) and Empty Team (0) do not.
        // Bob's hidden Stewards shift does not count in Crew active.
        const teams = new VolunteerDirectory(context).getTeams();
        expect(teams).toMatchObject([
            {
                activeCount: 2,
                activeFirstNames: [ 'Alice', 'Clara' ],
                isUserTeam: false,
                slug: 'crew',
                totalCount: 3,
            },
            {
                activeCount: 1,
                activeFirstNames: [ 'John' ],
                isUserTeam: true,
                slug: 'crew-care',
                totalCount: 1,
            },
        ]);

        const crew = new VolunteerDirectory(context).getTeamDetail('crew');
        expect(crew?.volunteers.map(v => ({
            activeShift: v.activeShift,
            backupUntil: v.backupUntil,
            id: v.id,
            isBackup: v.isBackup,
            leaderRole: v.leaderRole,
        }))).toEqual([
            { activeShift: 'Backup', backupUntil: '15:00', id: 20, isBackup: true,
                leaderRole: undefined },
            { activeShift: undefined, backupUntil: undefined, id: 21, isBackup: undefined,
                leaderRole: undefined },
            { activeShift: 'Stewards Post', backupUntil: undefined, id: 22, isBackup: undefined,
                leaderRole: 'Senior' },
        ]);

        expect(new VolunteerDirectory(context).getTeamDetail('stewards')).toBeUndefined();
    });

    it('merges contiguous backup shifts for backupUntil while ignoring gaps and hidden teams',
        () =>
    {
        const context = makeContext({
            shifts: [
                { id: 1, teamId: 1, name: 'Backup' },
                { id: 2, teamId: 3, name: 'Backup' },
            ],
            assignments: [
                { id: 101, shiftId: 1, userId: 20, startMs: kSat('12:00'), endMs: kSat('14:00') },
                { id: 102, shiftId: 1, userId: 20, startMs: kSat('14:00'), endMs: kSat('15:30') },
                // Hidden-team contiguous backup must be ignored:
                { id: 103, shiftId: 2, userId: 20, startMs: kSat('15:30'), endMs: kSat('16:30') },
                // Non-contiguous backup after a gap must not extend backupUntil:
                { id: 104, shiftId: 1, userId: 20, startMs: kSat('17:00'), endMs: kSat('18:00') },
            ],
            teams: [
                { id: 1, slug: 'crew', name: 'Crew' },
                { id: 2, slug: 'crew-care', name: 'Crew Care' },
                { id: 3, slug: 'stewards', name: 'Stewards' },
            ],
            teamVisibility: new Map([ [ 2, new Set([ 1 ]) ] ]),
            volunteers: [
                { id: 10, name: 'Viewer', participations: [ { teamId: 2, roleId: 1 } ] },
                { id: 20, name: 'Alice Backup',
                    participations: [ { teamId: 1, roleId: 1 }, { teamId: 3, roleId: 1 } ] },
            ],
        });

        const crew = new VolunteerDirectory(context).getTeamDetail('crew');
        expect(crew?.volunteers.map(v => ({
            backupUntil: v.backupUntil,
            id: v.id,
            isBackup: v.isBackup,
        }))).toEqual([
            { backupUntil: '15:30', id: 20, isBackup: true },
        ]);
    });

    it('resolves nextShiftAt for off-shift volunteers on the same logical day', () => {
        const context = makeContext({
            shifts: [
                { id: 1, teamId: 1, name: 'Bags Desk' },
                { id: 2, teamId: 1, name: 'Backup' },
                { id: 3, teamId: 3, name: 'Stewards Post' },
            ],
            assignments: [
                { id: 101, shiftId: 1, userId: 20, startMs: kSat('19:30'), endMs: kSat('21:00') },
                // Post-midnight before 04:00 belongs to logical Saturday:
                { id: 102, shiftId: 2, userId: 21, startMs: kSun('01:30'), endMs: kSun('02:30') },
                // 04:00 rolls over to logical Sunday:
                { id: 103, shiftId: 1, userId: 22, startMs: kSun('04:00'), endMs: kSun('06:00') },
                // Hidden team shift at 15:00 must be skipped in favour of visible 20:00 shift:
                { id: 104, shiftId: 3, userId: 23, startMs: kSat('15:00'), endMs: kSat('16:00') },
                { id: 105, shiftId: 1, userId: 23, startMs: kSat('20:00'), endMs: kSat('22:00') },
                // Hidden team shift only -> nextShiftAt remains undefined:
                { id: 106, shiftId: 3, userId: 24, startMs: kSat('15:00'), endMs: kSat('16:00') },
                // Unavailable volunteer with a later shift -> nextShiftAt remains undefined:
                { id: 107, shiftId: 1, userId: 25, startMs: kSat('19:30'), endMs: kSat('21:00') },
            ],
            teams: [
                { id: 1, slug: 'bags', name: 'Bags' },
                { id: 2, slug: 'crew-care', name: 'Crew Care' },
                { id: 3, slug: 'stewards', name: 'Stewards' },
            ],
            teamVisibility: new Map([ [ 2, new Set([ 1 ]) ] ]),
            volunteers: [
                { id: 10, name: 'Viewer', participations: [ { teamId: 2, roleId: 1 } ] },
                { id: 20, name: 'Alice SameDay', participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 21, name: 'Bob LateBackup', participations: [ { teamId: 1, roleId: 2 } ] },
                { id: 22, name: 'Clara NextDay', participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 23, name: 'Dan MixedTeams',
                    participations: [ { teamId: 1, roleId: 1 }, { teamId: 3, roleId: 1 } ] },
                { id: 24, name: 'Eve HiddenOnly',
                    participations: [ { teamId: 1, roleId: 1 }, { teamId: 3, roleId: 1 } ] },
                {
                    id: 25,
                    name: 'Frank Unavailable',
                    participations: [ { teamId: 1, roleId: 1 } ],
                    availability: {
                        exceptions: [
                            { startMs: kSat('12:00'), endMs: kSat('17:00'), state: 'unavailable' },
                        ],
                        requestedTimeslotIds: [],
                    },
                },
            ],
        });

        const team = new VolunteerDirectory(context).getTeamDetail('bags');
        expect(team?.volunteers.map(v => ({
            id: v.id,
            leaderRole: v.leaderRole,
            nextShiftAt: v.nextShiftAt,
            unavailableUntil: v.unavailableUntil,
        }))).toEqual([
            { id: 20, leaderRole: undefined, nextShiftAt: '19:30', unavailableUntil: undefined },
            { id: 21, leaderRole: 'Senior', nextShiftAt: '01:30', unavailableUntil: undefined },
            { id: 22, leaderRole: undefined, nextShiftAt: undefined, unavailableUntil: undefined },
            { id: 23, leaderRole: undefined, nextShiftAt: '20:00', unavailableUntil: undefined },
            { id: 24, leaderRole: undefined, nextShiftAt: undefined, unavailableUntil: undefined },
            { id: 25, leaderRole: undefined, nextShiftAt: undefined,
                unavailableUntil: 'at 17:00' },
        ]);
    });

    it('returns self schedule with shifts and favourited programme events grouped by day', async () => {
        mockGetFavouritedActivityIds.mockResolvedValue(new Set([ 500, 502 ]));

        const context = makeContext({
            areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
            activities: [
                { id: 500, title: 'Opening Ceremony', type: kActivityType.Program, visible: true },
                { id: 501, title: 'Internal Briefing', type: kActivityType.Internal, visible: false },
                { id: 502, title: 'Unscheduled Internal', type: kActivityType.Internal, visible: false },
            ],
            timeslots: [
                { id: 900, activityId: 500, locationId: 10, startMs: kSat('16:00'), endMs: kSat('17:00') },
            ],
            shifts: [
                { id: 50, teamId: 2, name: 'Opening Crowd Control', activityId: 500 },
                { id: 51, teamId: 2, name: 'Crew Briefing', activityId: 501 },
                { id: 52, teamId: 2, name: 'Info Desk', locationId: 10 },
            ],
            assignments: [
                { id: 100, shiftId: 50, userId: 10, startMs: kFri('14:00'), endMs: kFri('16:00') },
                { id: 101, shiftId: 51, userId: 10, startMs: kSat('12:00'), endMs: kSat('15:00') },
                { id: 102, shiftId: 52, userId: 10, startMs: kSat('15:00'), endMs: kSat('16:00') },
            ],
            teams: [ { id: 2, slug: 'crew-care', name: 'Crew Care', enableDutyBook: true } ],
            volunteers: [
                { id: 10, name: 'John Viewer', participations: [ { teamId: 2, roleId: 1 } ] },
            ],
            boundaryHours: { beforeStart: 2, afterEnd: 2 },
        });

        const schedule = await new VolunteerDirectory(context).getSchedule(10);
        expect(schedule).toMatchObject({
            canEditAvatar: true,
            hasFavourites: true,
            hasShifts: true,
            isSelf: true,
        });

        // Saturday (active/upcoming) is sorted before Friday (past).
        expect(schedule?.days.map(day => ({
            isPast: day.isPast,
            label: day.label,
            entries: day.entries.map(e => ({
                activityId: e.activityId,
                state: e.state,
                title: e.title,
                type: e.type,
            })),
        }))).toEqual([
            {
                isPast: false,
                label: 'Saturday',
                entries: [
                    { activityId: 501, state: 'active', title: 'Crew Briefing', type: 'shift' },
                    { activityId: kInternalActivityOffset + 52, state: 'default',
                        title: 'Info Desk', type: 'shift' },
                    { activityId: 500, state: 'default', title: 'Opening Ceremony', type: 'favourite' },
                ],
            },
            {
                isPast: true,
                label: 'Friday',
                entries: [
                    { activityId: 500, state: 'past', title: 'Opening Crowd Control', type: 'shift' },
                ],
            },
        ]);
    });

    it('uses visible own team for colleague colour and never leaks hidden team names', async () => {
        const context = makeContext({
            shifts: [ { id: 50, teamId: 1, name: 'Host Patrol' } ],
            assignments: [
                { id: 100, shiftId: 50, userId: 10, startMs: kSat('10:00'), endMs: kSat('11:00') },
                { id: 101, shiftId: 50, userId: 20, startMs: kSat('10:00'), endMs: kSat('11:00') },
                { id: 102, shiftId: 50, userId: 30, startMs: kSat('10:00'), endMs: kSat('11:00') },
                { id: 103, shiftId: 50, userId: 40, startMs: kSat('10:00'), endMs: kSat('11:00') },
                { id: 104, shiftId: 50, userId: 50, startMs: kSat('10:00'), endMs: kSat('11:00') },
            ],
            teams: [
                { id: 1, slug: 'hosts', name: 'Hosts', colourLight: '#c2185b' },
                { id: 2, slug: 'stewards', name: 'Stewards', colourLight: '#8bc34a' },
                { id: 3, slug: 'av', name: 'Audio & Video', colourLight: '#42a5f5' },
                { id: 4, slug: 'secret', name: 'Secret Team', colourLight: '#000000' },
            ],
            teamVisibility: new Map([ [ 1, new Set([ 2, 3 ]) ] ]),
            volunteers: [
                { id: 10, participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 20, participations: [ { teamId: 2, roleId: 1 } ] },
                // Multi-team (Stewards + Hosts) on Hosts shift -> prefers Hosts:
                { id: 30, participations: [ { teamId: 2, roleId: 1 }, { teamId: 1, roleId: 1 } ] },
                // Multi-team (Stewards + A/V) -> uses first visible team (Stewards):
                { id: 40, participations: [ { teamId: 2, roleId: 1 }, { teamId: 3, roleId: 1 } ] },
                // First participation is hidden Secret Team -> falls back to visible Stewards:
                { id: 50, participations: [ { teamId: 4, roleId: 1 }, { teamId: 2, roleId: 1 } ] },
            ],
        }, { currentTime: zdt('2026-06-06T10:30:00+02:00') });

        const schedule = await new VolunteerDirectory(context).getSchedule(10);
        const entry = schedule?.days[0]?.entries[0];
        expect(entry?.type === 'shift' ? entry.shiftDetails.colleagues : undefined).toMatchObject([
            { id: 30, isCrossTeam: false, teamColour: '#c2185b' },
            { id: 20, isCrossTeam: true, teamColour: '#8bc34a', teamName: 'Stewards' },
            { id: 40, isCrossTeam: true, teamColour: '#8bc34a', teamName: 'Stewards' },
            { id: 50, isCrossTeam: true, teamColour: '#8bc34a', teamName: 'Stewards' },
        ]);
        expect(entry?.type === 'shift' ? entry.shiftDetails.colleagues[0].teamName : 'x')
            .toBeUndefined();
    });

    it('projects backup cancel state and suppresses canOffer for self-offered backups', async () => {
        mockReadSetting.mockResolvedValue(true);

        const context = makeContext({
            shifts: [
                { id: 51, teamId: 1, categoryId: 2, categoryName: 'Backup', name: 'Backup' },
            ],
            assignments: [
                { id: 700, shiftId: 51, userId: 10, startMs: kSat('13:20'), endMs: kSat('14:20') },
                { id: 701, shiftId: 51, userId: 10, startMs: kSat('15:00'), endMs: kSat('16:00') },
                { id: 702, shiftId: 51, userId: 10, startMs: kSat('17:00'), endMs: kSat('18:00') },
            ],
            teams: [ { id: 1, slug: 'crew', name: 'Crew', enableDutyBook: true } ],
            volunteers: [ { id: 10, participations: [ { teamId: 1, roleId: 1 } ] } ],
        }, { currentTime: zdt('2026-06-06T13:00:00+02:00') });

        mockConnection.expect('selectOneColumnManyRows', () => [ 700, 701 ]);
        const schedule = await new VolunteerDirectory(context).getSchedule(10);
        const entries = schedule?.days[0]?.entries.filter(e => e.type === 'shift') ?? [];
        expect(entries.map(e => ({
            backupCancelState: e.backupCancelState,
            id: e.assignmentId,
            isSoleBackupCover: e.isSoleBackupCover,
            offerAction: e.offerAction,
        }))).toEqual([
            { backupCancelState: 'past-cutoff', id: 700, isSoleBackupCover: undefined,
                offerAction: undefined },
            { backupCancelState: 'available', id: 701, isSoleBackupCover: true,
                offerAction: undefined },
            { backupCancelState: undefined, id: 702, isSoleBackupCover: undefined,
                offerAction: 'direct-offer' },
        ]);
    });

    it('sets hasScheduledTeam only for visible teams with scheduling enabled', async () => {
        const baseOptions: BuildTestEventStateOptions = {
            teams: [
                { id: 1, slug: 'unscheduled', name: 'Unscheduled', enableScheduling: false },
                { id: 2, slug: 'scheduled', name: 'Scheduled', enableScheduling: true },
                { id: 3, slug: 'hidden-scheduled', name: 'Hidden', enableScheduling: true },
            ],
            volunteers: [
                { id: 10, name: 'Attendee', firstName: 'Attendee',
                    participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 11, name: 'Volunteer', firstName: 'Volunteer',
                    participations: [ { teamId: 2, roleId: 1 } ] },
                { id: 12, name: 'Multi Hidden', firstName: 'Multi',
                    participations: [
                        { teamId: 1, roleId: 1 },
                        { teamId: 3, roleId: 1 },
                    ] },
            ],
        };

        const selfUnscheduled = await new VolunteerDirectory(
            makeContext(baseOptions, { userId: 10 })).getSchedule(10);
        expect(selfUnscheduled?.hasScheduledTeam).toBe(false);

        const selfScheduled = await new VolunteerDirectory(
            makeContext(baseOptions, { userId: 11 })).getSchedule(11);
        expect(selfScheduled?.hasScheduledTeam).toBe(true);

        // Viewer 10 can see team 1 (unscheduled) but not team 3 (hidden-scheduled).
        const otherWithHiddenTeam = await new VolunteerDirectory(
            makeContext(baseOptions, { userId: 10 })).getSchedule(12);
        expect(otherWithHiddenTeam?.hasScheduledTeam).toBe(false);
    });

    it('disallows offering or swapping shifts with a category tone', async () => {
        mockReadSetting.mockResolvedValue(true);

        const options: BuildTestEventStateOptions = {
            shifts: [
                { id: 1, teamId: 1, name: 'Briefing', categoryTone: 'Organisation',
                    countsContribution: true },
                { id: 2, teamId: 1, name: 'Registration Desk', countsContribution: true },
            ],
            assignments: [
                { id: 101, shiftId: 1, userId: 10, startMs: kSat('14:00'), endMs: kSat('15:00') },
                { id: 102, shiftId: 2, userId: 10, startMs: kSat('16:00'), endMs: kSat('18:00') },
                { id: 201, shiftId: 1, userId: 20, startMs: kSat('19:00'), endMs: kSat('20:00') },
            ],
            teams: [
                { id: 1, slug: 'stewards', name: 'Stewards', enableShiftSwaps: true },
            ],
            volunteers: [
                { id: 10, name: 'Alex', firstName: 'Alex',
                    participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 20, name: 'Ben', firstName: 'Ben',
                    participations: [ { teamId: 1, roleId: 1 } ] },
            ],
        };

        mockConnection.expect('selectManyRows', () => []);
        const ownSchedule = await new VolunteerDirectory(
            makeContext(options, { userId: 10 })).getSchedule(10, {
            offerSettings: { 'schedule-enable-shift-offers': true },
        });
        const ownBriefing = ownSchedule?.days[0]?.entries[0];
        expect(ownBriefing?.type === 'shift' && ownBriefing.offerAction).toBeUndefined();
    });

    it('hides colleagues and no-relief notices when more than 12 colleagues share a shift',
        async () => {
            const volunteers = Array.from({ length: 15 }, (_, index) => ({
                id: 10 + index,
                name: `Volunteer ${String(index + 1).padStart(2, '0')}`,
                firstName: `Volunteer${index + 1}`,
                participations: [ { teamId: 1, roleId: 1 } ],
            }));

            const options: BuildTestEventStateOptions = {
                shifts: [
                    { id: 1, teamId: 1, name: 'Twelve Colleagues', countsContribution: true },
                    { id: 2, teamId: 1, name: 'Thirteen Colleagues', countsContribution: true },
                ],
                assignments: [
                    // 13 volunteers on shift 1 => 12 colleagues for volunteer 10:
                    ...volunteers.slice(0, 13).map((volunteer, index) => ({
                        id: 100 + index,
                        shiftId: 1,
                        userId: volunteer.id,
                        startMs: kSat('12:00'),
                        endMs: kSat('14:00'),
                    })),
                    // 14 volunteers on shift 2 => 13 colleagues for volunteer 10:
                    ...volunteers.slice(0, 14).map((volunteer, index) => ({
                        id: 200 + index,
                        shiftId: 2,
                        userId: volunteer.id,
                        startMs: kSat('15:00'),
                        endMs: kSat('17:00'),
                    })),
                    // Relief volunteer after shift 2:
                    {
                        id: 300,
                        shiftId: 2,
                        userId: volunteers[14].id,
                        startMs: kSat('17:00'),
                        endMs: kSat('19:00'),
                    },
                ],
                teams: [ { id: 1, slug: 'stewards', name: 'Stewards' } ],
                volunteers,
            };

            const schedule = await new VolunteerDirectory(
                makeContext(options, { userId: 10 })).getSchedule(10);
            const entries = schedule?.days[0]?.entries ?? [];
            expect(entries).toHaveLength(2);

            const twelveEntry = entries[0];
            expect(twelveEntry.type).toBe('shift');
            if (twelveEntry.type === 'shift') {
                expect(twelveEntry.shiftDetails.colleagues).toHaveLength(12);
                expect(twelveEntry.shiftDetails.hideColleagues).toBeUndefined();
                expect(twelveEntry.shiftDetails.hideNoRelief).toBeUndefined();
            }

            const thirteenEntry = entries[1];
            expect(thirteenEntry.type).toBe('shift');
            if (thirteenEntry.type === 'shift') {
                expect(thirteenEntry.shiftDetails.colleagues).toEqual([ /* none */ ]);
                expect(thirteenEntry.shiftDetails.hideColleagues).toBe(true);
                expect(thirteenEntry.shiftDetails.hideNoRelief).toBe(true);
                expect(thirteenEntry.shiftDetails.after).toHaveLength(1);
            }
        });

    it('loads unified offer data, omits overlapping teammates, and tracks omitted count',
        async () =>
    {
        mockReadSetting.mockResolvedValue(true);

        const baseOptions: BuildTestEventStateOptions = {
            shifts: [
                { id: 1, teamId: 1, name: 'Main Stage', countsContribution: true },
                { id: 2, teamId: 1, name: 'Info Desk', countsContribution: true },
                { id: 3, teamId: 1, name: 'Backup', countsContribution: false },
            ],
            assignments: [
                mkAssignment(101, 1, 10, kSat('14:00'), kSat('16:00')),
                mkAssignment(102, 2, 10, kSun('10:00'), kSun('12:00')),
                mkAssignment(201, 2, 20, kSun('14:00'), kSun('16:00')),
                mkAssignment(202, 1, 20, kSun('10:00'), kSun('12:00')),
                mkAssignment(301, 2, 30, kSat('18:00'), kSat('20:00')),
                mkAssignment(302, 1, 30, kSun('02:15'), kSun('03:00')),
                mkAssignment(401, 1, 40, kSat('14:00'), kSat('16:00')),
                mkAssignment(501, 3, 50, kSat('18:00'), kSat('20:00')),
            ],
            teams: [ { id: 1, slug: 'stewards', name: 'Stewards', enableShiftSwaps: true,
                shiftOfferApproval: true } ],
            volunteers: [
                mkVolunteer(10, 'Alex', [ 1 ]),
                mkVolunteer(20, 'Zara', [ 1 ]),
                mkVolunteer(30, 'Aaron', [ 1 ]),
                mkVolunteer(40, 'Clasher', [ 1 ]),
                mkVolunteer(50, 'BackupOnly', [ 1 ]),
            ],
        };

        mockConnection.expect('selectManyRows', () => []);
        const ready = await new VolunteerDirectory(makeContext(baseOptions))
            .getShiftOfferData(101);
        expect(ready?.status).toBe('ready');
        if (ready?.status === 'ready') {
            expect(ready.data.canOfferToAnyone).toBe(true);
            expect(ready.data.canSwap).toBe(true);
            expect(ready.data.closedWithinCutoff).toBe(false);
            expect(ready.data.requiresOfferApproval).toBe(true);
            expect(ready.data.omittedTeammatesCount).toBe(2);
            expect(ready.data.days).toEqual([
                { dateKey: '2026-06-06', label: 'Saturday', shortLabel: 'Sat' },
                { dateKey: '2026-06-07', label: 'Sunday', shortLabel: 'Sun' },
            ]);
            expect(ready.data.teammates.map(t => ({
                name: t.name,
                shifts: t.shifts.map(s => ({
                    dayKey: s.dayKey,
                    dayLabel: s.dayLabel,
                    id: s.assignmentId,
                })),
            }))).toEqual([
                {
                    name: 'Aaron',
                    shifts: [
                        { dayKey: '2026-06-06', dayLabel: 'Saturday', id: 301 },
                        { dayKey: '2026-06-06', dayLabel: 'Saturday', id: 302 },
                    ],
                },
                {
                    name: 'Zara',
                    shifts: [
                        { dayKey: '2026-06-07', dayLabel: 'Sunday', id: 201 },
                    ],
                },
            ]);
        }

        // Pending outgoing swap returns active-state so the route redirects back to schedule:
        mockConnection.expect('selectManyRows', () => [
            { requesterScheduleId: 101, requesterUserId: 10, swapId: 1, swapToken: 't1',
                targetScheduleId: 301, targetUserId: 30, teamId: 1 },
        ]);
        expect(await new VolunteerDirectory(makeContext(baseOptions)).getShiftOfferData(101))
            .toEqual({ status: 'active-state' });

        // Inside the 30-min cut-off: open offers close while swaps remain open if enabled:
        const cutoffContext = makeContext(baseOptions, {
            currentTime: zdt('2026-06-06T13:45:00+02:00'),
        });
        mockConnection.expect('selectManyRows', () => []);
        const cutoffResult = await new VolunteerDirectory(cutoffContext).getShiftOfferData(101);
        expect(cutoffResult?.status).toBe('ready');
        if (cutoffResult?.status === 'ready') {
            expect(cutoffResult.data.canOfferToAnyone).toBe(false);
            expect(cutoffResult.data.closedWithinCutoff).toBe(true);
            expect(cutoffResult.data.canSwap).toBe(true);
        }

        // Inside cut-off with swaps disabled on the team -> ineligible (undefined):
        const offersOnlyCutoff = makeContext({
            ...baseOptions,
            teams: [ { id: 1, slug: 'stewards', name: 'Stewards', enableShiftSwaps: false } ],
        }, { currentTime: zdt('2026-06-06T13:45:00+02:00') });
        mockConnection.expect('selectManyRows', () => []);
        expect(await new VolunteerDirectory(offersOnlyCutoff).getShiftOfferData(101))
            .toBeUndefined();
    });

    it('derives unified offerAction on own schedule across cut-off, team flags, and active state',
        async () =>
    {
        mockReadSetting.mockResolvedValue(true);

        const options: BuildTestEventStateOptions = {
            shifts: [
                { id: 1, teamId: 1, name: 'Swap Team Shift', countsContribution: true },
                { id: 2, teamId: 2, name: 'Offer Only Shift', countsContribution: true },
            ],
            assignments: [
                // Swap-enabled team, inside cut-off (still 'chooser' because swaps stay open):
                { id: 101, shiftId: 1, userId: 10, startMs: kSat('13:15'), endMs: kSat('14:00') },
                // Offers-only team, inside cut-off ('past-cutoff'):
                { id: 102, shiftId: 2, userId: 10, startMs: kSat('13:20'), endMs: kSat('14:00') },
                // Offers-only team, outside cut-off ('direct-offer'):
                { id: 103, shiftId: 2, userId: 10, startMs: kSat('16:00'), endMs: kSat('17:00') },
                // Offered shift -> offerAction suppressed:
                { id: 104, shiftId: 1, userId: 10, startMs: kSat('18:00'), endMs: kSat('19:00'),
                    available: true },
            ],
            teams: [
                { id: 1, slug: 'stewards', name: 'Stewards', enableShiftSwaps: true },
                { id: 2, slug: 'crew', name: 'Crew', enableShiftSwaps: false },
            ],
            volunteers: [
                { id: 10, name: 'Alex', firstName: 'Alex',
                    participations: [
                        { teamId: 1, roleId: 1 },
                        { teamId: 2, roleId: 1 },
                    ] },
            ],
        };

        mockConnection.expect('selectManyRows', () => []);
        const schedule = await new VolunteerDirectory(makeContext(options)).getSchedule(10, {
            offerSettings: { 'schedule-enable-shift-offers': true },
        });
        const entries = schedule?.days[0]?.entries.filter(e => e.type === 'shift') ?? [];
        expect(entries.map(e => ({ id: e.assignmentId, offerAction: e.offerAction }))).toEqual([
            { id: 101, offerAction: 'chooser' },
            { id: 102, offerAction: 'past-cutoff' },
            { id: 103, offerAction: 'direct-offer' },
            { id: 104, offerAction: undefined },
        ]);
    });

    it('populates location labels and detects overlapping shift clashes on favourited events',
        async () =>
    {
        mockGetFavouritedActivityIds.mockResolvedValue(new Set([ 500, 501, 502 ]));

        const context = makeContext({
            areas: [
                { id: 1, name: 'Main Building', type: kActivityType.Program },
                { id: 2, name: 'Game Room', type: kActivityType.Program },
            ],
            locations: [
                { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program },
                { id: 11, areaId: 2, name: 'Game Room', type: kActivityType.Program },
            ],
            activities: [
                { id: 500, title: 'Opening Ceremony', type: kActivityType.Program, visible: true },
                { id: 501, title: 'Cosplay Contest', type: kActivityType.Program, visible: true },
                { id: 502, title: 'Retro Tournament', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                // Overlaps shift 50 (14:00-16:00):
                { id: 900, activityId: 500, locationId: 10,
                    startMs: kSat('14:30'), endMs: kSat('15:30') },
                // Adjacent to shift 50 (16:00-17:00), does not clash:
                { id: 901, activityId: 501, locationId: 11,
                    startMs: kSat('16:00'), endMs: kSat('17:00') },
                // Overlaps both shift 50 and shift 51 -> picks earliest overlapping shift (50):
                { id: 902, activityId: 502, locationId: 10,
                    startMs: kSat('15:30'), endMs: kSat('18:30') },
            ],
            shifts: [
                { id: 50, teamId: 2, name: 'Crowd Control', locationId: 10 },
                { id: 51, teamId: 2, name: 'Info Desk', locationId: 10 },
            ],
            assignments: [
                { id: 100, shiftId: 50, userId: 10, startMs: kSat('14:00'), endMs: kSat('16:00') },
                { id: 101, shiftId: 51, userId: 10, startMs: kSat('18:00'), endMs: kSat('19:00') },
            ],
            teams: [ { id: 2, slug: 'crew-care', name: 'Crew Care' } ],
            volunteers: [
                { id: 10, name: 'John Viewer', participations: [ { teamId: 2, roleId: 1 } ] },
            ],
        });

        const schedule = await new VolunteerDirectory(context).getSchedule(10);
        const favourites = schedule?.days[0]?.entries
            .filter(entry => entry.type === 'favourite') ?? [];

        expect(favourites.map(entry => ({
            clash: entry.clash,
            location: entry.location,
            title: entry.title,
        }))).toEqual([
            {
                clash: { time: '14:00–16:00', title: 'Crowd Control' },
                location: 'Main Hall · Main Building',
                title: 'Opening Ceremony',
            },
            {
                clash: { time: '14:00–16:00', title: 'Crowd Control' },
                location: 'Main Hall · Main Building',
                title: 'Retro Tournament',
            },
            {
                clash: undefined,
                location: 'Game Room',
                title: 'Cosplay Contest',
            },
        ]);
    });
});
