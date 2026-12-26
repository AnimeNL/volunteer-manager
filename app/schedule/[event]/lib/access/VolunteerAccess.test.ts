// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { VolunteerAccess } from './VolunteerAccess';
import { buildTestEventState } from '@lib/test/eventState';

import { kActivityType } from '@lib/database';
import { kInternalActivityOffset } from '@lib/event';

const fullAccess = (
    teamIds: number[],
    overrides: Partial<{
        canEditAvatar: boolean;
        canViewPhoneNumber: boolean;
        editableNoteTeamIds: number[];
        isSelf: boolean;
        readableNoteTeamIds: number[];
    }> = {}) => ({
    level: 'full' as const,
    isSelf: overrides.isSelf ?? false,
    visibleTeamIds: new Set(teamIds),
    canEditAvatar: overrides.canEditAvatar ?? false,
    canViewPhoneNumber: overrides.canViewPhoneNumber ?? false,
    readableNoteTeamIds: new Set(overrides.readableNoteTeamIds ?? []),
    editableNoteTeamIds: new Set(overrides.editableNoteTeamIds ?? []),
});

const sharedAccess = (sharedTeamIds: number[], canViewPhoneNumber = false) => ({
    level: 'shared-shift' as const,
    isSelf: false as const,
    sharedTeamIds: new Set(sharedTeamIds),
    canEditAvatar: false,
    canViewPhoneNumber,
});

const part = (
    userId: number, teamId: number, isLeader = false, roleId?: number,
) => ({ userId, teamId, isLeader, roleId });

const kEventSlug = '2026';

const kTeamCrew = { id: 1, slug: 'crew' };
const kTeamCrewCare = { id: 2, slug: 'crew-care' };
const kTeamStewards = { id: 3, slug: 'stewards' };
const kTeamHosts = { id: 4, slug: 'hosts' };

const kDefaultTeams = [ kTeamCrew, kTeamCrewCare, kTeamStewards, kTeamHosts ];

const kHourMs = 60 * 60 * 1000;
const hour = (offsetHours: number) => 1_780_000_000_000 + offsetHours * kHourMs;

interface ShiftSpec {
    scheduleId: number;
    userId: number;
    shiftId: number;
    shiftTeamId: number;
    startMs: number;
    endMs: number;
    activityId?: number;
    hideColleagues?: boolean;
}

const shift = (
    scheduleId: number, userId: number, shiftId: number, shiftTeamId: number,
    startMs: number, endMs: number, activityId?: number, hideColleagues?: boolean): ShiftSpec => ({
    scheduleId, userId, shiftId, shiftTeamId, startMs, endMs, activityId, hideColleagues,
});

interface PolicyOverrides {
    viewerUserId?: number;
    access?: AccessControl;
    teams?: readonly { id: number; slug: string; enableDutyBook?: boolean }[];
    teamVisibility?: ReadonlyMap<number, ReadonlySet<number>>;
    participations?: readonly {
        userId: number;
        teamId: number;
        roleId?: number;
        isLeader: boolean;
    }[];
    shifts?: readonly ShiftSpec[];
}

function createPolicy(overrides: PolicyOverrides = {}): VolunteerAccess {
    const rolesMap = new Map([
        [ 1, { id: 1, name: 'Volunteer', order: 1, isLeader: false } ],
        [ 2, { id: 2, name: 'Senior', order: 2, isLeader: true } ],
    ]);

    const volunteersByUser = new Map<number, {
        id: number;
        participations: { teamId: number; roleId: number }[];
    }>();

    for (const participation of overrides.participations ?? []) {
        const roleId = participation.roleId ?? (participation.isLeader ? 2 : 1);
        if (!rolesMap.has(roleId)) {
            rolesMap.set(roleId, {
                id: roleId, name: `Role ${roleId}`, order: roleId, isLeader: participation.isLeader,
            });
        }

        let volunteer = volunteersByUser.get(participation.userId);
        if (!volunteer) {
            volunteer = { id: participation.userId, participations: [] };
            volunteersByUser.set(participation.userId, volunteer);
        }
        volunteer.participations.push({ teamId: participation.teamId, roleId });
    }

    const shifts = overrides.shifts ?? [];
    const shiftDefs = new Map<number, {
        id: number;
        teamId: number;
        name: string;
        activityId?: number;
        hideColleagues?: boolean;
    }>();
    for (const entry of shifts) {
        if (!shiftDefs.has(entry.shiftId)) {
            shiftDefs.set(entry.shiftId, {
                id: entry.shiftId,
                teamId: entry.shiftTeamId,
                name: `Shift ${entry.shiftId}`,
                activityId: entry.activityId,
                hideColleagues: entry.hideColleagues,
            });
        }
    }

    const eventState = buildTestEventState({
        event: { id: 1, slug: kEventSlug },
        shifts: [ ...shiftDefs.values() ],
        assignments: shifts.map(entry => ({
            id: entry.scheduleId,
            shiftId: entry.shiftId,
            userId: entry.userId,
            startMs: entry.startMs,
            endMs: entry.endMs,
        })),
        teams: overrides.teams ?? kDefaultTeams,
        roles: [ ...rolesMap.values() ],
        teamVisibility: overrides.teamVisibility,
        volunteers: [ ...volunteersByUser.values() ],
        boundaryHours: { beforeStart: 0, afterEnd: 0 },
    });

    return new VolunteerAccess(
        eventState, overrides.viewerUserId ?? 100, overrides.access ?? new AccessControl({}),
        kEventSlug);
}

describe('VolunteerAccess', () => {
    describe('own team and default isolation', () => {
        it('grants full access to own team and isolates unrelated teams by default', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [
                    part(1, kTeamCrew.id),
                    part(2, kTeamCrew.id),
                    part(3, kTeamStewards.id, true),
                ],
                shifts: [
                    shift(10, 1, 500, kTeamStewards.id, hour(10), hour(12)),
                    shift(11, 2, 501, kTeamCrew.id, hour(10), hour(12)),
                    shift(12, 3, 502, kTeamStewards.id, hour(14), hour(16)),
                ],
            });

            expect(policy.isMemberTeam(kTeamCrew.id)).toBe(true);
            expect(policy.isMemberTeam('crew')).toBe(true);
            expect(policy.isMemberTeam('stewards')).toBe(false);

            expect(policy.canSeeTeam(kTeamCrew.id)).toBe(true);
            expect(policy.canSeeTeam('crew')).toBe(true);
            expect(policy.canSeeTeam('stewards')).toBe(false);
            expect(policy.canSeeTeam('unknown')).toBe(false);

            expect(policy.queryVolunteer(1)).toEqual(
                fullAccess([ kTeamCrew.id ], {
                    isSelf: true, canEditAvatar: true, canViewPhoneNumber: true,
                }));
            expect(policy.canSeeShift(10)).toBe(true);

            expect(policy.queryVolunteer(2)).toEqual(fullAccess([ kTeamCrew.id ]));
            expect(policy.canSeeShift(11)).toBe(true);

            expect(policy.queryVolunteer(3)).toBeUndefined();
            expect(policy.canSeeShift(12)).toBe(false);
            expect(policy.canSeeShift(999)).toBe(false);
        });

        it('ignores participations in teams disabled for the event', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                teams: [ kTeamCrew ],
                participations: [ part(1, kTeamCrew.id), part(2, kTeamHosts.id) ],
                teamVisibility: new Map([ [ kTeamCrew.id, new Set([ kTeamHosts.id ]) ] ]),
            });

            expect(policy.canSeeTeam(kTeamCrew.id)).toBe(true);
            expect(policy.canSeeTeam(kTeamHosts.id)).toBe(false);
            expect(policy.queryVolunteer(2)).toBeUndefined();
        });
    });

    describe('directional standing team visibility', () => {
        it('grants 1-hop directional visibility without reverse or transitive leakage', () => {
            const teamVisibility = new Map<number, ReadonlySet<number>>([
                [ kTeamCrewCare.id, new Set([ kTeamCrew.id ]) ],
                [ kTeamCrew.id, new Set([ kTeamStewards.id ]) ],
            ]);
            const participations = [
                part(1, kTeamCrewCare.id),
                part(2, kTeamCrew.id, true),
                part(3, kTeamStewards.id),
            ];

            // Crew Care sees Crew (1-hop), but NOT Stewards (2-hop transitive).
            const crewCarePolicy = createPolicy({
                viewerUserId: 1, teamVisibility, participations,
            });
            expect(crewCarePolicy.isMemberTeam('crew-care')).toBe(true);
            expect(crewCarePolicy.isMemberTeam('crew')).toBe(false);
            expect(crewCarePolicy.canSeeTeam('crew-care')).toBe(true);
            expect(crewCarePolicy.canSeeTeam('crew')).toBe(true);
            expect(crewCarePolicy.canSeeTeam('stewards')).toBe(false);
            expect(crewCarePolicy.queryVolunteer(2)).toEqual(
                fullAccess([ kTeamCrew.id ], { canViewPhoneNumber: true }));
            expect(crewCarePolicy.queryVolunteer(3)).toBeUndefined();

            // Crew does NOT see Crew Care because the edge is directional.
            const crewPolicy = createPolicy({ viewerUserId: 2, teamVisibility, participations });
            expect(crewPolicy.canSeeTeam('crew')).toBe(true);
            expect(crewPolicy.canSeeTeam('stewards')).toBe(true);
            expect(crewPolicy.canSeeTeam('crew-care')).toBe(false);
            expect(crewPolicy.queryVolunteer(1)).toBeUndefined();
        });
    });

    describe('privileged team-scoped access', () => {
        it('grants team visibility, notes, and avatar access via scoped permissions', () => {
            const access = new AccessControl({
                grants: [
                    { permission: 'volunteers.participation:read', event: kEventSlug, team: 'crew' },
                    { permission: 'volunteers.participation:update', event: kEventSlug, team: 'crew' },
                    { permission: 'volunteers.schedules:read', event: kEventSlug, team: 'stewards' },
                    { permission: 'volunteers.participation:read', event: '2025', team: 'hosts' },
                    'organisation.avatars',
                ],
            });
            const policy = createPolicy({
                viewerUserId: 99,  // non-participating staff
                access,
                participations: [
                    part(1, kTeamCrew.id),
                    part(2, kTeamStewards.id),
                    part(3, kTeamHosts.id),
                ],
            });

            expect(policy.isMemberTeam('crew')).toBe(false);
            expect(policy.canSeeTeam('crew')).toBe(true);
            expect(policy.canSeeTeam('stewards')).toBe(true);
            expect(policy.canSeeTeam('hosts')).toBe(false);
            expect(policy.queryVolunteer(99)).toBeUndefined();

            // Crew: participation:read + update grants phone number, readable/editable notes.
            expect(policy.queryVolunteer(1)).toEqual(
                fullAccess([ kTeamCrew.id ], {
                    canEditAvatar: true, canViewPhoneNumber: true,
                    readableNoteTeamIds: [ kTeamCrew.id ], editableNoteTeamIds: [ kTeamCrew.id ],
                }));
            // Stewards: schedules:read grants directory visibility, not notes or non-leader phone.
            expect(policy.queryVolunteer(2)).toEqual(
                fullAccess([ kTeamStewards.id ], { canEditAvatar: true }));
            // Hosts: grant was for a different event, so invisible.
            expect(policy.queryVolunteer(3)).toBeUndefined();
        });
    });

    describe('shared-shift visibility', () => {
        it('projects shared-shift access, leader phone visibility, and excludes non-participants', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [
                    part(1, kTeamCrew.id),
                    part(2, kTeamStewards.id),
                    part(3, kTeamStewards.id, true),
                    part(4, kTeamHosts.id),
                    // userId 5 is deliberately absent (cancelled/non-accepted)
                ],
                shifts: [
                    shift(100, 1, 50, kTeamCrew.id, hour(12), hour(15), 500),
                    // Outgoing handoff (same shiftId)
                    shift(201, 2, 50, kTeamCrew.id, hour(9), hour(12), 500),
                    // Incoming handoff (different shiftId, same activityId, leader)
                    shift(202, 3, 60, kTeamStewards.id, hour(15), hour(18), 500),
                    // Unrelated shift for colleague 3 on another day: must stay hidden
                    shift(203, 3, 70, kTeamStewards.id, hour(20), hour(22), 501),
                    // Different shift and activity at overlapping time: must NOT match
                    shift(204, 4, 80, kTeamHosts.id, hour(12), hour(15), 502),
                    // Orphaned schedule row for a non-accepted user: must NOT leak
                    shift(205, 5, 50, kTeamCrew.id, hour(12), hour(15), 500),
                ],
            });

            expect(policy.canSeeTeam('stewards')).toBe(false);
            expect(policy.canSeeTeam('hosts')).toBe(false);
            expect(policy.queryVolunteer(2)).toEqual(sharedAccess([ kTeamCrew.id ]));
            expect(policy.queryVolunteer(3)).toEqual(sharedAccess([ kTeamStewards.id ], true));
            expect(policy.queryVolunteer(4)).toBeUndefined();
            expect(policy.queryVolunteer(5)).toBeUndefined();
            expect(policy.canSeeShift(201)).toBe(true);
            expect(policy.canSeeShift(202)).toBe(true);
            expect(policy.canSeeShift(203)).toBe(false);
            expect(policy.canSeeShift(204)).toBe(false);
            expect(policy.canSeeShift(205)).toBe(false);
        });
    });

    describe('multi-team volunteers and borrowed shifts', () => {
        it('isolates hidden team memberships and shifts for multi-team volunteers', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                access: new AccessControl({
                    grants: [
                        { permission: 'volunteers.participation', event: kEventSlug, team: 'crew' },
                    ],
                }),
                participations: [
                    part(1, kTeamCrew.id, true),
                    // Multi-team volunteer: regular in Crew, leader in Stewards
                    part(2, kTeamCrew.id),
                    part(2, kTeamStewards.id, true),
                    part(3, kTeamCrew.id),
                ],
                shifts: [
                    shift(100, 1, 50, kTeamCrew.id, hour(10), hour(12), 500),
                    shift(201, 2, 51, kTeamCrew.id, hour(14), hour(16)),
                    shift(202, 2, 52, kTeamStewards.id, hour(16), hour(18)),
                    shift(203, 2, 53, kTeamStewards.id, hour(11), hour(13), 500),
                    shift(301, 3, 54, kTeamStewards.id, hour(9), hour(10)),
                ],
            });

            expect(policy.queryVolunteer(2)).toEqual(
                fullAccess([ kTeamCrew.id ], {
                    canViewPhoneNumber: true,
                    readableNoteTeamIds: [ kTeamCrew.id ], editableNoteTeamIds: [ kTeamCrew.id ],
                }));
            expect(policy.canSeeShift(201)).toBe(true);
            expect(policy.canSeeShift(202)).toBe(false);
            expect(policy.canSeeShift(203)).toBe(true);
            expect(policy.canSeeShift(301)).toBe(true);
        });

        it('does not expose phone numbers from leader roles in hidden teams', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [
                    part(1, kTeamCrew.id),
                    part(2, kTeamCrew.id),
                    part(2, kTeamStewards.id, true),
                    part(3, kTeamHosts.id),
                    part(3, kTeamStewards.id, true),
                ],
                shifts: [
                    shift(100, 1, 50, kTeamCrew.id, hour(10), hour(12), 500),
                    shift(201, 3, 51, kTeamHosts.id, hour(10), hour(12), 500),
                ],
            });

            expect(policy.queryVolunteer(2)).toMatchObject({
                level: 'full', visibleTeamIds: new Set([ kTeamCrew.id ]), canViewPhoneNumber: false,
            });
            expect(policy.queryVolunteer(3)).toMatchObject({
                level: 'shared-shift',
                sharedTeamIds: new Set([ kTeamHosts.id ]),
                canViewPhoneNumber: false,
            });
        });

        it('does not bridge hidden teams when any shift sets hideColleagues', () => {
            const cases: [ boolean, boolean, boolean ][] = [
                [ true, true, true ],   // same shiftId, both hidden
                [ true, false, false ], // shared activityId, viewer hidden
                [ false, true, false ], // shared activityId, other hidden
            ];

            for (const [ viewerHidden, otherHidden, sameShift ] of cases) {
                const activityId = sameShift ? undefined : 500;
                const policy = createPolicy({
                    viewerUserId: 1,
                    participations: [
                        part(1, kTeamCrew.id),
                        part(2, kTeamHosts.id, true),
                        part(3, kTeamCrew.id),
                    ],
                    shifts: [
                        shift(100, 1, 50, kTeamCrew.id, hour(10), hour(11),
                            activityId, viewerHidden),
                        shift(200, 2, sameShift ? 50 : 51, sameShift ? kTeamCrew.id : kTeamHosts.id,
                            hour(10), hour(11), activityId, otherHidden),
                        shift(300, 3, 50, kTeamCrew.id, hour(10), hour(11),
                            activityId, viewerHidden),
                    ],
                });

                expect(policy.queryVolunteer(2)).toBeUndefined();
                expect(policy.canSeeShift(200)).toBe(false);
                expect(policy.canSeeShift(100)).toBe(true);
                expect(policy.canSeeShift(300)).toBe(true);
            }
        });
    });

    describe('duty book access', () => {
        it('grants access to enabled member teams and event.duty-book read teams only', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                access: new AccessControl({
                    grants: [
                        { permission: 'event.duty-book', event: kEventSlug,
                            team: kTeamStewards.slug },
                        { permission: 'event.duty-book', event: kEventSlug,
                            team: kTeamCrewCare.slug },
                    ],
                }),
                teams: [
                    { ...kTeamCrew, enableDutyBook: true },
                    { ...kTeamCrewCare, enableDutyBook: false },
                    { ...kTeamStewards, enableDutyBook: true },
                    { ...kTeamHosts, enableDutyBook: true },
                ],
                participations: [ part(1, kTeamCrew.id), part(1, kTeamCrewCare.id) ],
            });

            expect(policy.canSeeDutyBook(kTeamCrew.id)).toBe(true);
            expect(policy.canSeeDutyBook(kTeamCrew.slug)).toBe(true);
            expect(policy.canReadHiddenDutyBook(kTeamCrew.id)).toBe(false);
            expect(policy.canSeeDutyBook(kTeamCrewCare.id)).toBe(false);
            expect(policy.canReadHiddenDutyBook(kTeamCrewCare.id)).toBe(false);
            expect(policy.canSeeDutyBook(kTeamStewards.id)).toBe(true);
            expect(policy.canReadHiddenDutyBook(kTeamStewards.id)).toBe(true);
            expect(policy.canReadHiddenDutyBook(kTeamStewards.slug)).toBe(true);
            expect(policy.canSeeDutyBook(kTeamHosts.id)).toBe(false);
            expect(policy.canReadHiddenDutyBook(kTeamHosts.id)).toBe(false);
            expect(policy.canSeeDutyBook('unknown')).toBe(false);
        });
    });

    describe('knowledge base category visibility', () => {
        it('evaluates role and team restrictions against viewer participations', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [
                    part(1, kTeamCrew.id, false, 10),
                    part(1, kTeamStewards.id, true, 20),
                    part(1, 999, false, 30), // disabled team
                ],
            });

            const cases: [ string[], string[], boolean ][] = [
                [ [], [], true ],
                [ [ '10' ], [], true ],
                [ [ '30' ], [], false ],
                [ [], [ `${kTeamStewards.id}` ], true ],
                [ [], [ `${kTeamHosts.id}` ], false ],
                [ [ '10' ], [ `${kTeamCrew.id}` ], true ],
                [ [ '20' ], [ `${kTeamCrew.id}` ], false ],
            ];
            for (const [ roles, teams, expected ] of cases)
                expect(policy.canSeeKnowledgeCategory({ roles, teams })).toBe(expected);
        });

        it('grants unrestricted Knowledge Base access via event.knowledge permission', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                access: new AccessControl({
                    grants: [ { permission: 'event.knowledge', event: kEventSlug } ],
                }),
                participations: [],
            });
            expect(policy.canSeeKnowledgeCategory({
                roles: [ '99' ], teams: [ `${kTeamHosts.id}` ],
            })).toBe(true);
        });
    });

    describe('team lead access', () => {
        it('grants lead access only for visible teams with volunteers.participation read', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                access: new AccessControl({
                    grants: [ {
                        permission: 'volunteers.participation:read',
                        event: kEventSlug,
                        team: kTeamStewards.slug,
                    } ],
                }),
                participations: [ part(1, kTeamCrew.id, true) ],
            });

            expect(policy.hasLeadTeams()).toBe(true);
            expect(policy.isTeamLead(kTeamStewards.id)).toBe(true);
            expect(policy.isTeamLead(kTeamStewards.slug)).toBe(true);
            expect(policy.isTeamLead(kTeamCrew.id)).toBe(false);
            expect(policy.isTeamLead(kTeamHosts.id)).toBe(false);
        });
    });

    describe('activity visibility', () => {
        it('allows public activities and hides synthetic shifts from isolated teams', () => {
            const eventState = buildTestEventState({
                areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
                locations: [
                    { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program },
                ],
                activities: [
                    { id: 500, title: 'Public Event', type: kActivityType.Program, visible: true },
                ],
                timeslots: [
                    { id: 1, activityId: 500, locationId: 10, startMs: hour(10), endMs: hour(12) },
                ],
                teams: kDefaultTeams.map(team => ({
                    id: team.id,
                    slug: team.slug,
                    name: team.slug,
                })),
                shifts: [
                    { id: 50, teamId: kTeamCrew.id, name: 'Crew Shift', locationId: 10 },
                    { id: 51, teamId: kTeamStewards.id, name: 'Steward Shift', locationId: 10 },
                ],
                assignments: [
                    { id: 100, shiftId: 50, userId: 2, startMs: hour(10), endMs: hour(12) },
                    { id: 101, shiftId: 51, userId: 3, startMs: hour(10), endMs: hour(12) },
                ],
                volunteers: [
                    { id: 1, name: 'Viewer', participations: [ { teamId: kTeamCrew.id, roleId: 1 } ] },
                    { id: 2, name: 'Crewmate', participations: [ { teamId: kTeamCrew.id, roleId: 1 } ] },
                    { id: 3, name: 'Steward', participations: [ { teamId: kTeamStewards.id, roleId: 1 } ] },
                ],
            });

            const policy = new VolunteerAccess(
                eventState, /* viewerUserId= */ 1, new AccessControl({}), kEventSlug);

            expect(policy.canSeeActivity(500)).toBe(true);
            expect(policy.canSeeActivity(kInternalActivityOffset + 50)).toBe(true);
            expect(policy.canSeeActivity(kInternalActivityOffset + 51)).toBe(false);
        });
    });
});
