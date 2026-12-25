// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { type BuildTestEventStateOptions, buildTestEvent, buildTestEventState, ms, zdt }
    from '@lib/test/eventState';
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
            result[setting] = setting === 'schedule-shift-offer-approval-cutoff-minutes'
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
const kSat = (time: string) => ms(`2026-06-06T${time}:00+02:00`);
const kFri = (time: string) => ms(`2026-06-05T${time}:00+02:00`);

function makeContext(
    eventStateOptions: BuildTestEventStateOptions,
    overrides?: {
        access?: AccessControl;
        currentTime?: Temporal.ZonedDateTime;
        userId?: number;
    })
{
    const eventState = buildTestEventState({ event: kEvent, ...eventStateOptions });
    return {
        access: overrides?.access ?? new AccessControl({}),
        currentTime: overrides?.currentTime ?? kDefaultCurrentTime,
        event: kEvent,
        eventState,
        user: { id: overrides?.userId ?? 10 },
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

    it('filters visible teams and rosters by shift access and team visibility', async () => {
        const context = makeContext(buildRosterOptions());

        // Crew Care (own) and Crew (visible) appear; Stewards (hidden) and Empty Team (0) do not.
        // Bob's hidden Stewards shift does not count in Crew active.
        const teams = await new VolunteerDirectory(context).getTeams();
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

        const crew = await new VolunteerDirectory(context).getTeamDetail('crew');
        expect(crew?.volunteers.map(v => ({
            activeShift: v.activeShift,
            id: v.id,
            isBackup: v.isBackup,
            roleLeader: v.roleLeader,
        }))).toEqual([
            { activeShift: 'Backup', id: 20, isBackup: true, roleLeader: undefined },
            { activeShift: undefined, id: 21, isBackup: undefined, roleLeader: undefined },
            { activeShift: 'Stewards Post', id: 22, isBackup: undefined, roleLeader: true },
        ]);

        expect(await new VolunteerDirectory(context).getTeamDetail('stewards')).toBeUndefined();
    });

    it('returns self schedule with shifts and favourited program events grouped by day', async () => {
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

    it('enforces visibility, hidden-shift isolation, and phone gating on volunteer schedules', async () => {
        const context = makeContext(buildRosterOptions());
        (context.eventState.volunteers.getVolunteer(21) as { phoneNumber?: string }).phoneNumber =
            '+31611111111';
        (context.eventState.volunteers.getVolunteer(22) as { phoneNumber?: string }).phoneNumber =
            '+31622222222';

        const bobSchedule = await new VolunteerDirectory(context).getSchedule(21);
        expect(bobSchedule).toMatchObject({
            accessLevel: 'full',
            canEditAvatar: false,
            hasShifts: false,
            isSelf: false,
            phoneNumber: undefined,
            subtitle: 'Volunteer · Crew',
        });

        // Hidden volunteer is non-enumerable; visible leader phone number is shown.
        expect(await new VolunteerDirectory(context).getSchedule(30)).toBeUndefined();
        expect((await new VolunteerDirectory(context).getSchedule(22))?.phoneNumber)
            .toBe('+31622222222');
    });

    it('resolves shift location, cross-team colleagues, and post-shift coverage', async () => {
        const context = makeContext({
            areas: [ { id: 1, name: 'Bakkerij 1', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
            activities: [
                { id: 500, title: 'Heat Blasters', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                { id: 900, activityId: 500, locationId: 10, startMs: kSat('12:00'), endMs: kSat('18:00') },
            ],
            shifts: [
                { id: 50, teamId: 1, name: 'Heat Blasters', activityId: 500 },
                { id: 60, teamId: 2, name: 'Heat Blasters (A/V)', activityId: 500 },
            ],
            assignments: [
                { id: 100, shiftId: 50, userId: 10, startMs: kSat('12:00'), endMs: kSat('14:00') },
                { id: 101, shiftId: 50, userId: 20, startMs: kSat('12:00'), endMs: kSat('15:00') },
                { id: 102, shiftId: 60, userId: 30, startMs: kSat('13:00'), endMs: kSat('14:00') },
                { id: 103, shiftId: 50, userId: 21, startMs: kSat('14:00'), endMs: kSat('16:00') },
                { id: 104, shiftId: 50, userId: 22, startMs: kSat('15:00'), endMs: kSat('18:00') },
            ],
            teams: [
                { id: 1, slug: 'stewards', name: 'Stewards', enableDutyBook: true },
                { id: 2, slug: 'av', name: 'Audio & Video' },
            ],
            volunteers: [
                { id: 10, name: 'Peter Viewer', participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 20, name: 'Tom Staying', participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 21, name: 'Joris Relief', participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 22, name: 'Later Person', participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 30, name: 'Elena CrossTeam', participations: [ { teamId: 2, roleId: 1 } ] },
            ],
            boundaryHours: { beforeStart: 2, afterEnd: 2 },
        });

        const schedule = await new VolunteerDirectory(context).getSchedule(10);
        const entry = schedule?.days[0]?.entries[0];
        expect(entry?.type === 'shift' ? entry.shiftDetails : undefined).toMatchObject({
            after: [
                { id: 21, isCrossTeam: false, until: '16:00' },
                { id: 20, isCrossTeam: false, until: '15:00' },
            ],
            colleagues: [
                { from: undefined, id: 20, isCrossTeam: false, until: undefined },
                { from: '13:00', id: 30, isCrossTeam: true, until: undefined },
            ],
            location: { id: 10 },
        });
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

    it('projects team-scoped volunteer notes based on read and update permissions', async () => {
        const context = makeContext(buildRosterOptions());
        const alice = context.eventState.volunteers.getVolunteer(20)!;
        (alice.participations[0] as { notes?: string }).notes = '  Has venue keys  ';
        (alice.participations[1] as { notes?: string }).notes = 'BHV certified';

        expect((await new VolunteerDirectory(context).getSchedule(20))?.notes).toEqual([]);

        const mixedView = await new VolunteerDirectory({
            ...context,
            access: new AccessControl({
                grants: [
                    { permission: 'volunteers.participation:read', event: '2026', team: 'crew' },
                    { permission: 'volunteers.participation:update', event: '2026', team: 'crew' },
                    { permission: 'volunteers.participation:read', event: '2026', team: 'stewards' },
                ],
            }),
            user: { id: 999 },
        }).getSchedule(20);
        expect(mixedView?.notes).toMatchObject([
            { canEdit: true, notes: 'Has venue keys', teamSlug: 'crew' },
            { canEdit: false, notes: 'BHV certified', teamSlug: 'stewards' },
        ]);
    });

    it('projects canOffer and offerStatus onto future self shifts when enabled', async () => {
        mockReadSetting.mockResolvedValue(true);

        const context = makeContext({
            areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Desk', type: kActivityType.Program } ],
            activities: [ { id: 100, title: 'Desk Duty', type: kActivityType.Program, visible: true } ],
            timeslots: [
                { id: 1000, activityId: 100, locationId: 10, startMs: kSat('12:00'), endMs: kSat('17:00') },
            ],
            shifts: [ { id: 1, teamId: 1, name: 'Desk Shift', activityId: 100 } ],
            assignments: [
                { id: 500, shiftId: 1, userId: 10, startMs: kSat('12:00'), endMs: kSat('14:00') },
                { id: 501, shiftId: 1, userId: 10, startMs: kSat('14:00'), endMs: kSat('15:00') },
                { id: 502, shiftId: 1, userId: 10, available: false,
                    offerRequestedMs: kSat('12:00'), startMs: kSat('15:00'), endMs: kSat('16:00') },
                { id: 503, shiftId: 1, userId: 10, available: true,
                    startMs: kSat('16:00'), endMs: kSat('17:00') },
            ],
            teams: [ { id: 1, slug: 'crew', name: 'Crew', enableDutyBook: true } ],
            volunteers: [ { id: 10, participations: [ { teamId: 1, roleId: 1 } ] } ],
        }, { currentTime: zdt('2026-06-06T12:30:00+02:00') });

        const schedule = await new VolunteerDirectory(context).getSchedule(10);
        const entries = schedule?.days[0]?.entries.filter(e => e.type === 'shift') ?? [];
        expect(entries.map(e => ({
            id: e.assignmentId,
            canOffer: e.canOffer,
            offerStatus: e.offerStatus,
        }))).toEqual([
            { id: 500, canOffer: false, offerStatus: undefined },
            { id: 501, canOffer: true, offerStatus: undefined },
            { id: 502, canOffer: true, offerStatus: 'pending' },
            { id: 503, canOffer: true, offerStatus: 'approved' },
        ]);
        expect(entries[1]?.fullTime).toContain('14:00');
    });

    it('sets hideNoRelief for self-continuing shifts and backup shifts', async () => {
        mockReadSetting.mockResolvedValue(true);

        const context = makeContext({
            shifts: [
                { id: 50, teamId: 1, name: 'Main Stage' },
                { id: 51, teamId: 1, categoryId: 2, categoryName: 'Backup', name: 'Backup' },
            ],
            assignments: [
                { id: 600, shiftId: 50, userId: 10, startMs: kSat('10:00'), endMs: kSat('12:00'),
                    available: false },
                { id: 601, shiftId: 50, userId: 10, startMs: kSat('12:00'), endMs: kSat('14:00'),
                    available: false },
                { id: 602, shiftId: 51, userId: 10, startMs: kSat('15:00'), endMs: kSat('16:00'),
                    available: false },
            ],
            teams: [ { id: 1, slug: 'crew', name: 'Crew', enableDutyBook: true } ],
            volunteers: [ { id: 10, participations: [ { teamId: 1, roleId: 1 } ] } ],
        }, { currentTime: zdt('2026-06-06T09:00:00+02:00') });

        mockConnection.expect('selectOneColumnManyRows', () => []);
        const schedule = await new VolunteerDirectory(context).getSchedule(10);
        const entries = schedule?.days[0]?.entries.filter(e => e.type === 'shift') ?? [];
        expect(entries.map(e => ({
            id: e.assignmentId,
            hideNoRelief: e.shiftDetails.hideNoRelief,
        }))).toEqual([
            { id: 600, hideNoRelief: true },
            { id: 601, hideNoRelief: undefined },
            { id: 602, hideNoRelief: true },
        ]);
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
            canOffer: e.canOffer,
            id: e.assignmentId,
            isSoleBackupCover: e.isSoleBackupCover,
        }))).toEqual([
            { backupCancelState: 'past-cutoff', canOffer: false, id: 700,
                isSoleBackupCover: undefined },
            { backupCancelState: 'available', canOffer: false, id: 701,
                isSoleBackupCover: true },
            { backupCancelState: undefined, canOffer: true, id: 702,
                isSoleBackupCover: undefined },
        ]);
    });

    it('omits colleagues, relief, and no-relief warnings for hideColleagues shifts', async () => {
        mockReadSetting.mockResolvedValue(true);

        const context = makeContext({
            shifts: [
                { id: 70, teamId: 1, name: 'Group Picture', hideColleagues: true },
            ],
            assignments: [
                { id: 700, shiftId: 70, userId: 10, startMs: kSat('12:00'), endMs: kSat('13:00') },
                { id: 701, shiftId: 70, userId: 20, startMs: kSat('12:00'), endMs: kSat('13:00') },
                { id: 702, shiftId: 70, userId: 30, startMs: kSat('13:00'), endMs: kSat('14:00') },
            ],
            teams: [ { id: 1, slug: 'crew', name: 'Crew', enableDutyBook: true } ],
            volunteers: [
                { id: 10, participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 20, participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 30, participations: [ { teamId: 1, roleId: 1 } ] },
            ],
        }, { currentTime: zdt('2026-06-06T09:00:00+02:00') });

        const schedule = await new VolunteerDirectory(context).getSchedule(10);
        const entry = schedule?.days[0]?.entries[0];
        expect(entry?.type === 'shift' ? entry.shiftDetails : undefined).toEqual({
            after: [],
            colleagues: [],
            hideNoRelief: true,
            location: undefined,
        });
    });

    it('marks active pending outgoing swaps in swap picker and ignores stale ones', async () => {
        mockReadSetting.mockResolvedValue(true);

        const context = makeContext({
            shifts: [
                { id: 1, teamId: 1, name: 'Main Stage', countsContribution: true },
                { id: 2, teamId: 1, name: 'Game Room', countsContribution: true },
            ],
            assignments: [
                { id: 101, shiftId: 1, userId: 10, startMs: kSat('14:00'), endMs: kSat('15:00') },
                { id: 102, shiftId: 2, userId: 10, startMs: kSat('16:00'), endMs: kSat('17:00') },
                { id: 201, shiftId: 1, userId: 20, startMs: kSat('18:00'), endMs: kSat('19:00') },
                // Stale target already started before currentTime (13:00):
                { id: 202, shiftId: 2, userId: 30, startMs: kSat('11:00'), endMs: kSat('12:00') },
            ],
            teams: [ { id: 1, slug: 'stewards', name: 'Stewards', enableShiftSwaps: true } ],
            volunteers: [
                { id: 10, name: 'Alex', firstName: 'Alex',
                    participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 20, name: 'Ben', firstName: 'Ben',
                    participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 30, name: 'Cara', firstName: 'Cara',
                    participations: [ { teamId: 1, roleId: 1 } ] },
            ],
        });

        mockConnection.expect('selectManyRows', () => [
            { requesterScheduleId: 101, requesterUserId: 10, swapId: 1, swapToken: 't1',
                targetScheduleId: 201, targetUserId: 20, teamId: 1 },
            { requesterScheduleId: 102, requesterUserId: 10, swapId: 2, swapToken: 't2',
                targetScheduleId: 202, targetUserId: 30, teamId: 1 },
        ]);

        const schedule = await new VolunteerDirectory(context).getSchedule(20);
        const entry = schedule?.days[0]?.entries[0];
        expect(entry?.type === 'shift' ? entry.swapState : undefined).toEqual({
            eligible: true,
            candidates: [
                expect.objectContaining({ assignmentId: 101, pendingSwapTarget: 'Ben' }),
                expect.objectContaining({ assignmentId: 102, pendingSwapTarget: undefined }),
            ],
        });
    });

    it('classifies viewer, target, and both clashes and picks the earliest conflict', async () => {
        mockReadSetting.mockResolvedValue(true);

        const context = makeContext({
            shifts: [
                { id: 1, teamId: 1, name: 'Main Stage', countsContribution: true },
                { id: 2, teamId: 1, name: 'Game Room', countsContribution: true },
                { id: 3, teamId: 1, name: 'Info Desk', countsContribution: true },
                { id: 4, teamId: 1, name: 'Early Briefing', countsContribution: false },
                { id: 5, teamId: 1, name: 'Late Briefing', countsContribution: false },
            ],
            assignments: [
                // Viewer candidates:
                { id: 101, shiftId: 1, userId: 10, startMs: kSat('14:00'), endMs: kSat('15:00') },
                { id: 102, shiftId: 2, userId: 10, startMs: kSat('16:00'), endMs: kSat('17:00') },
                { id: 103, shiftId: 3, userId: 10, startMs: kSat('18:00'), endMs: kSat('19:00') },
                // Non-contributing viewer shifts overlapping target shift 202 (21:00-22:30):
                { id: 104, shiftId: 5, userId: 10, startMs: kSat('21:45'), endMs: kSat('22:15') },
                { id: 105, shiftId: 4, userId: 10, startMs: kSat('21:30'), endMs: kSat('22:00') },
                // Ben's shifts:
                { id: 201, shiftId: 1, userId: 20, startMs: kSat('14:30'), endMs: kSat('15:30') },
                { id: 203, shiftId: 3, userId: 20, startMs: kSat('16:30'), endMs: kSat('17:30') },
                { id: 204, shiftId: 1, userId: 20, startMs: kSat('20:00'), endMs: kSat('20:30') },
                // Cara's shifts (teammate-only clash against all viewer shifts):
                { id: 301, shiftId: 1, userId: 30, startMs: kSat('14:00'), endMs: kSat('15:00') },
                { id: 302, shiftId: 2, userId: 30, startMs: kSat('16:00'), endMs: kSat('17:00') },
                { id: 303, shiftId: 3, userId: 30, startMs: kSat('18:00'), endMs: kSat('19:00') },
                { id: 304, shiftId: 1, userId: 30, startMs: kSat('23:00'), endMs: kSat('23:30') },
                // Dan's shift (clean target for viewer's earliest-conflict check):
                { id: 401, shiftId: 2, userId: 40, startMs: kSat('21:00'), endMs: kSat('22:30') },
            ],
            teams: [ { id: 1, slug: 'stewards', name: 'Stewards', enableShiftSwaps: true } ],
            volunteers: [
                { id: 10, name: 'Alex', firstName: 'Alex',
                    participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 20, name: 'Ben', firstName: 'Ben',
                    participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 30, name: 'Cara', firstName: 'Cara',
                    participations: [ { teamId: 1, roleId: 1 } ] },
                { id: 40, name: 'Dan', firstName: 'Dan',
                    participations: [ { teamId: 1, roleId: 1 } ] },
            ],
        });

        mockConnection.expect('selectManyRows', () => []);
        const ben = await new VolunteerDirectory(context).getSchedule(20);
        const benShifts = ben?.days[0]?.entries.filter(entry => entry.type === 'shift') ?? [];
        const ben201 = benShifts.find(entry => entry.assignmentId === 201);
        const ben204 = benShifts.find(entry => entry.assignmentId === 204);
        expect(ben201?.swapState).toEqual({
            eligible: true,
            candidates: [
                expect.objectContaining({ assignmentId: 101, clash: undefined }),
                expect.objectContaining({ assignmentId: 102, clash: { kind: 'both' } }),
                expect.objectContaining({
                    assignmentId: 103,
                    clash: { kind: 'viewer', shiftName: 'Main Stage' },
                }),
            ],
        });
        expect(ben204?.swapState).toEqual({
            eligible: true,
            candidates: [
                expect.objectContaining({ assignmentId: 101, clash: { kind: 'target' } }),
                expect.objectContaining({ assignmentId: 102, clash: { kind: 'target' } }),
                expect.objectContaining({ assignmentId: 103, clash: undefined }),
            ],
        });

        mockConnection.expect('selectManyRows', () => []);
        const dan = await new VolunteerDirectory(context).getSchedule(40);
        const dan401 = dan?.days[0]?.entries.find(
            entry => entry.type === 'shift' && entry.assignmentId === 401);
        expect(dan401?.type === 'shift' ? dan401.swapState : undefined).toEqual({
            eligible: false,
            reason: 'Clashes with Early Briefing.',
        });

        mockConnection.expect('selectManyRows', () => []);
        const cara = await new VolunteerDirectory(context).getSchedule(30);
        const cara304 = cara?.days[0]?.entries.find(
            entry => entry.type === 'shift' && entry.assignmentId === 304);
        expect(cara304?.type === 'shift' ? cara304.swapState : undefined).toEqual({
            eligible: false,
            reason: 'Clashes with Cara’s schedule.',
        });
    });
});
