// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { VolunteerAccess } from './VolunteerAccess';
import { buildTestEventState } from '@lib/test/eventState';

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

function shift(
    scheduleId: number, userId: number, shiftId: number, shiftTeamId: number,
    startMs: number, endMs: number, activityId?: number, hideColleagues?: boolean): ShiftSpec
{
    return {
        scheduleId, userId, shiftId, shiftTeamId, startMs, endMs, activityId, hideColleagues,
    };
}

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
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 3, teamId: kTeamStewards.id, isLeader: true },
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

            expect(policy.queryVolunteer(1)).toEqual({
                level: 'full',
                isSelf: true,
                visibleTeamIds: new Set([ kTeamCrew.id ]),
                canEditAvatar: true,
                canViewPhoneNumber: true,
                readableNoteTeamIds: new Set(),
                editableNoteTeamIds: new Set(),
            });
            expect(policy.canSeeShift(10)).toBe(true);

            expect(policy.queryVolunteer(2)).toEqual({
                level: 'full',
                isSelf: false,
                visibleTeamIds: new Set([ kTeamCrew.id ]),
                canEditAvatar: false,
                canViewPhoneNumber: false,
                readableNoteTeamIds: new Set(),
                editableNoteTeamIds: new Set(),
            });
            expect(policy.canSeeShift(11)).toBe(true);

            expect(policy.queryVolunteer(3)).toBeUndefined();
            expect(policy.canSeeShift(12)).toBe(false);
            expect(policy.canSeeShift(999)).toBe(false);
        });

        it('ignores participations in teams disabled for the event', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                teams: [ kTeamCrew ],
                participations: [
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamHosts.id, isLeader: false },
                ],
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
                { userId: 1, teamId: kTeamCrewCare.id, isLeader: false },
                { userId: 2, teamId: kTeamCrew.id, isLeader: true },
                { userId: 3, teamId: kTeamStewards.id, isLeader: false },
            ];

            // Crew Care sees Crew (1-hop), but NOT Stewards (2-hop transitive).
            const crewCarePolicy = createPolicy({
                viewerUserId: 1,
                teamVisibility,
                participations,
            });
            expect(crewCarePolicy.isMemberTeam('crew-care')).toBe(true);
            expect(crewCarePolicy.isMemberTeam('crew')).toBe(false);
            expect(crewCarePolicy.canSeeTeam('crew-care')).toBe(true);
            expect(crewCarePolicy.canSeeTeam('crew')).toBe(true);
            expect(crewCarePolicy.canSeeTeam('stewards')).toBe(false);

            expect(crewCarePolicy.queryVolunteer(2)).toEqual({
                level: 'full',
                isSelf: false,
                visibleTeamIds: new Set([ kTeamCrew.id ]),
                canEditAvatar: false,
                canViewPhoneNumber: true,
                readableNoteTeamIds: new Set(),
                editableNoteTeamIds: new Set(),
            });
            expect(crewCarePolicy.queryVolunteer(3)).toBeUndefined();

            // Crew does NOT see Crew Care because the edge is directional.
            const crewPolicy = createPolicy({
                viewerUserId: 2,
                teamVisibility,
                participations,
            });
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
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamStewards.id, isLeader: false },
                    { userId: 3, teamId: kTeamHosts.id, isLeader: false },
                ],
            });

            expect(policy.isMemberTeam('crew')).toBe(false);
            expect(policy.canSeeTeam('crew')).toBe(true);
            expect(policy.canSeeTeam('stewards')).toBe(true);
            expect(policy.canSeeTeam('hosts')).toBe(false);
            expect(policy.queryVolunteer(99)).toBeUndefined();

            // Crew: participation:read + update grants phone number, readable/editable notes.
            expect(policy.queryVolunteer(1)).toEqual({
                level: 'full',
                isSelf: false,
                visibleTeamIds: new Set([ kTeamCrew.id ]),
                canEditAvatar: true,
                canViewPhoneNumber: true,
                readableNoteTeamIds: new Set([ kTeamCrew.id ]),
                editableNoteTeamIds: new Set([ kTeamCrew.id ]),
            });

            // Stewards: schedules:read grants directory visibility, not notes or non-leader phone.
            expect(policy.queryVolunteer(2)).toEqual({
                level: 'full',
                isSelf: false,
                visibleTeamIds: new Set([ kTeamStewards.id ]),
                canEditAvatar: true,
                canViewPhoneNumber: false,
                readableNoteTeamIds: new Set(),
                editableNoteTeamIds: new Set(),
            });

            // Hosts: grant was for a different event, so invisible.
            expect(policy.queryVolunteer(3)).toBeUndefined();
        });
    });

    describe('shared-shift and exact-touching handoff visibility', () => {
        it('matches shared shiftId or activityId with overlap and exact-touching handoffs', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamStewards.id, isLeader: false },
                    { userId: 3, teamId: kTeamStewards.id, isLeader: true },
                    { userId: 4, teamId: kTeamHosts.id, isLeader: false },
                    { userId: 5, teamId: kTeamHosts.id, isLeader: false },
                    { userId: 6, teamId: kTeamHosts.id, isLeader: false },
                ],
                shifts: [
                    // Viewer: 12:00-15:00 and back-to-back 15:00-17:00 (must not self-match)
                    shift(100, 1, 50, kTeamCrew.id, hour(12), hour(15), 500),
                    shift(101, 1, 50, kTeamCrew.id, hour(15), hour(17), 500),
                    // Outgoing handoff (09:00-12:00, same shiftId)
                    shift(201, 2, 50, kTeamCrew.id, hour(9), hour(12), 500),
                    // Incoming handoff (15:00-18:00, different shiftId, same activityId, leader)
                    shift(202, 3, 60, kTeamStewards.id, hour(15), hour(18), 500),
                    // Overlapping colleague (13:00-14:00, same activityId)
                    shift(203, 4, 60, kTeamStewards.id, hour(13), hour(14), 500),
                    // Non-touching gap (starts 1ms after viewer ends): must NOT match
                    shift(204, 5, 50, kTeamCrew.id, hour(17) + 1, hour(19), 500),
                    // Unrelated shift for colleague 4 on another day: must stay hidden
                    shift(205, 4, 70, kTeamHosts.id, hour(20), hour(22), 501),
                    // Different shift and activity at overlapping time: must NOT match
                    shift(206, 6, 80, kTeamHosts.id, hour(12), hour(15), 502),
                ],
            });

            expect(policy.canSeeTeam('crew')).toBe(true);
            expect(policy.canSeeTeam('stewards')).toBe(false);
            expect(policy.canSeeTeam('hosts')).toBe(false);

            expect(policy.queryVolunteer(2)).toEqual({
                level: 'shared-shift',
                isSelf: false,
                sharedTeamIds: new Set([ kTeamCrew.id ]),
                canEditAvatar: false,
                canViewPhoneNumber: false,
            });

            expect(policy.queryVolunteer(3)).toEqual({
                level: 'shared-shift',
                isSelf: false,
                sharedTeamIds: new Set([ kTeamStewards.id ]),
                canEditAvatar: false,
                canViewPhoneNumber: true,
            });

            expect(policy.canSeeShift(201)).toBe(true);
            expect(policy.canSeeShift(202)).toBe(true);
            expect(policy.canSeeShift(203)).toBe(true);
            expect(policy.canSeeShift(204)).toBe(false);
            expect(policy.canSeeShift(205)).toBe(false);
            expect(policy.canSeeShift(206)).toBe(false);

            expect(policy.queryVolunteer(5)).toBeUndefined();
            expect(policy.queryVolunteer(6)).toBeUndefined();
        });

        it('matches internal shifts only by shiftId and ignores non-participants', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamStewards.id, isLeader: false },
                    { userId: 3, teamId: kTeamHosts.id, isLeader: false },
                    // userId 4 is deliberately absent (cancelled/non-accepted)
                ],
                shifts: [
                    shift(100, 1, 50, kTeamCrew.id, hour(10), hour(12)),
                    // Same internal shiftId: matches
                    shift(201, 2, 50, kTeamCrew.id, hour(12), hour(14)),
                    // Different internal shiftId, both activityId undefined: must NOT match
                    shift(202, 3, 51, kTeamHosts.id, hour(10), hour(12)),
                    // Orphaned schedule row for a non-accepted user: must NOT leak
                    shift(203, 4, 50, kTeamCrew.id, hour(10), hour(12)),
                ],
            });

            expect(policy.canSeeShift(201)).toBe(true);
            expect(policy.queryVolunteer(2)?.level).toBe('shared-shift');
            expect(policy.queryVolunteer(3)).toBeUndefined();
            expect(policy.queryVolunteer(4)).toBeUndefined();
            expect(policy.canSeeShift(202)).toBe(false);
            expect(policy.canSeeShift(203)).toBe(false);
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
                    { userId: 1, teamId: kTeamCrew.id, isLeader: true },
                    // Multi-team volunteer: regular in Crew, leader in Stewards
                    { userId: 2, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamStewards.id, isLeader: true },
                    { userId: 3, teamId: kTeamCrew.id, isLeader: false },
                ],
                shifts: [
                    shift(100, 1, 50, kTeamCrew.id, hour(10), hour(12), 500),
                    // User 2's Crew shift (visible)
                    shift(201, 2, 51, kTeamCrew.id, hour(14), hour(16)),
                    // User 2's Stewards shift, non-overlapping (hidden)
                    shift(202, 2, 52, kTeamStewards.id, hour(16), hour(18)),
                    // User 2's Stewards shift, overlapping viewer on activity 500 (visible)
                    shift(203, 2, 53, kTeamStewards.id, hour(11), hour(13), 500),
                    // User 3 (Crew only) borrowed onto a Stewards-owned shift (visible)
                    shift(301, 3, 54, kTeamStewards.id, hour(9), hour(10)),
                ],
            });

            expect(policy.queryVolunteer(2)).toEqual({
                level: 'full',
                isSelf: false,
                visibleTeamIds: new Set([ kTeamCrew.id ]),
                canEditAvatar: false,
                canViewPhoneNumber: true,
                readableNoteTeamIds: new Set([ kTeamCrew.id ]),
                editableNoteTeamIds: new Set([ kTeamCrew.id ]),
            });

            expect(policy.canSeeShift(201)).toBe(true);
            expect(policy.canSeeShift(202)).toBe(false);
            expect(policy.canSeeShift(203)).toBe(true);
            expect(policy.canSeeShift(301)).toBe(true);
        });

        it('does not expose phone number from a leader role in a hidden team', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamStewards.id, isLeader: true },
                ],
            });

            expect(policy.queryVolunteer(2)).toEqual({
                level: 'full',
                isSelf: false,
                visibleTeamIds: new Set([ kTeamCrew.id ]),
                canEditAvatar: false,
                canViewPhoneNumber: false,
                readableNoteTeamIds: new Set(),
                editableNoteTeamIds: new Set(),
            });
        });

        it('does not expose phone number from a hidden leader role on shared shifts', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    // User 2 is only in hidden teams: regular in Hosts (shared), leader in Stewards
                    { userId: 2, teamId: kTeamHosts.id, isLeader: false },
                    { userId: 2, teamId: kTeamStewards.id, isLeader: true },
                ],
                shifts: [
                    shift(100, 1, 50, kTeamCrew.id, hour(10), hour(12), 500),
                    shift(201, 2, 51, kTeamHosts.id, hour(10), hour(12), 500),
                ],
            });

            expect(policy.queryVolunteer(2)).toEqual({
                level: 'shared-shift',
                isSelf: false,
                sharedTeamIds: new Set([ kTeamHosts.id ]),
                canEditAvatar: false,
                canViewPhoneNumber: false,
            });
        });

        it('does not elevate co-shift visibility for shifts marked hideColleagues', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamHosts.id, isLeader: true },
                    { userId: 3, teamId: kTeamCrew.id, isLeader: false },
                ],
                shifts: [
                    shift(100, 1, 50, kTeamCrew.id, hour(10), hour(11), undefined, true),
                    shift(200, 2, 50, kTeamCrew.id, hour(10), hour(11), undefined, true),
                    shift(300, 3, 50, kTeamCrew.id, hour(10), hour(11), undefined, true),
                ],
            });

            expect(policy.queryVolunteer(2)).toBeUndefined();
            expect(policy.canSeeShift(200)).toBe(false);
            expect(policy.canSeeShift(100)).toBe(true);
            expect(policy.canSeeShift(300)).toBe(true);
        });

        it('does not bridge hidden teams across a shared activityId when either shift sets hideColleagues', () => {
            const viewerHidden = createPolicy({
                viewerUserId: 1,
                participations: [
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamHosts.id, isLeader: true },
                ],
                shifts: [
                    shift(100, 1, 50, kTeamCrew.id, hour(10), hour(11), 500, true),
                    shift(200, 2, 51, kTeamHosts.id, hour(10), hour(11), 500, false),
                ],
            });

            expect(viewerHidden.queryVolunteer(2)).toBeUndefined();
            expect(viewerHidden.canSeeShift(200)).toBe(false);

            const otherHidden = createPolicy({
                viewerUserId: 1,
                participations: [
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 2, teamId: kTeamHosts.id, isLeader: true },
                ],
                shifts: [
                    shift(100, 1, 50, kTeamCrew.id, hour(10), hour(11), 500, false),
                    shift(200, 2, 51, kTeamHosts.id, hour(10), hour(11), 500, true),
                ],
            });

            expect(otherHidden.queryVolunteer(2)).toBeUndefined();
            expect(otherHidden.canSeeShift(200)).toBe(false);
        });
    });

    describe('duty book access', () => {
        it('grants access to enabled member teams and event.duty-book read teams only', () => {
            const teams = [
                { ...kTeamCrew, enableDutyBook: true },
                { ...kTeamCrewCare, enableDutyBook: false },
                { ...kTeamStewards, enableDutyBook: true },
                { ...kTeamHosts, enableDutyBook: true },
            ];

            const access = new AccessControl({
                grants: [
                    { permission: 'event.duty-book', event: kEventSlug, team: kTeamStewards.slug },
                    { permission: 'event.duty-book', event: kEventSlug, team: kTeamCrewCare.slug },
                ],
            });

            const policy = createPolicy({
                viewerUserId: 1,
                access,
                teams,
                participations: [
                    { userId: 1, teamId: kTeamCrew.id, isLeader: false },
                    { userId: 1, teamId: kTeamCrewCare.id, isLeader: false },
                ],
            });

            // Own team with Duty Book enabled: visible, hidden entries not readable.
            expect(policy.canSeeDutyBook(kTeamCrew.id)).toBe(true);
            expect(policy.canSeeDutyBook(kTeamCrew.slug)).toBe(true);
            expect(policy.canReadHiddenDutyBook(kTeamCrew.id)).toBe(false);

            // Team with Duty Book disabled: invisible even with membership and read permission.
            expect(policy.canSeeDutyBook(kTeamCrewCare.id)).toBe(false);
            expect(policy.canReadHiddenDutyBook(kTeamCrewCare.id)).toBe(false);

            // Non-member team with Duty Book enabled and read permission: visible + hidden entries.
            expect(policy.canSeeDutyBook(kTeamStewards.id)).toBe(true);
            expect(policy.canReadHiddenDutyBook(kTeamStewards.id)).toBe(true);
            expect(policy.canReadHiddenDutyBook(kTeamStewards.slug)).toBe(true);

            // Non-member team without permission, or unknown team: invisible.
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
                    { userId: 1, teamId: kTeamCrew.id, roleId: 10, isLeader: false },
                    { userId: 1, teamId: kTeamStewards.id, roleId: 20, isLeader: true },
                    // Disabled team participation should be ignored:
                    { userId: 1, teamId: 999, roleId: 30, isLeader: false },
                ],
            });

            expect(policy.canSeeKnowledgeCategory({ roles: [], teams: [] })).toBe(true);
            expect(policy.canSeeKnowledgeCategory({ roles: [ '10' ], teams: [] })).toBe(true);
            expect(policy.canSeeKnowledgeCategory({ roles: [ '30' ], teams: [] })).toBe(false);
            expect(policy.canSeeKnowledgeCategory({
                roles: [], teams: [ `${kTeamStewards.id}` ],
            })).toBe(true);
            expect(policy.canSeeKnowledgeCategory({
                roles: [], teams: [ `${kTeamHosts.id}` ],
            })).toBe(false);

            // Combined role + team restrictions must match on the same participation.
            expect(policy.canSeeKnowledgeCategory({
                roles: [ '10' ], teams: [ `${kTeamCrew.id}` ],
            })).toBe(true);
            expect(policy.canSeeKnowledgeCategory({
                roles: [ '20' ], teams: [ `${kTeamCrew.id}` ],
            })).toBe(false);
        });

        it('grants unrestricted Knowledge Base access via event.knowledge permission', () => {
            const access = new AccessControl({
                grants: [ { permission: 'event.knowledge', event: kEventSlug } ],
            });

            const policy = createPolicy({ viewerUserId: 1, access, participations: [] });
            expect(policy.canSeeKnowledgeCategory({
                roles: [ '99' ], teams: [ `${kTeamHosts.id}` ],
            })).toBe(true);
        });
    });

    describe('team lead access', () => {
        it('grants lead access only for visible teams with volunteers.participation read', () => {
            const access = new AccessControl({
                grants: [
                    {
                        permission: 'volunteers.participation:read',
                        event: kEventSlug,
                        team: kTeamStewards.slug,
                    },
                ],
            });

            const policy = createPolicy({
                viewerUserId: 1,
                access,
                participations: [ { userId: 1, teamId: kTeamCrew.id, isLeader: false } ],
            });

            expect(policy.hasLeadTeams()).toBe(true);
            expect(policy.isTeamLead(kTeamStewards.id)).toBe(true);
            expect(policy.isTeamLead(kTeamStewards.slug)).toBe(true);
            expect(policy.isTeamLead(kTeamCrew.id)).toBe(false);
            expect(policy.isTeamLead(kTeamHosts.id)).toBe(false);
        });

        it('returns false when viewer has no volunteers.participation read permission', () => {
            const policy = createPolicy({
                viewerUserId: 1,
                participations: [ { userId: 1, teamId: kTeamCrew.id, isLeader: true } ],
            });

            expect(policy.hasLeadTeams()).toBe(false);
            expect(policy.isTeamLead(kTeamCrew.id)).toBe(false);
        });
    });
});
