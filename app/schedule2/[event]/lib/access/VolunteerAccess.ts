// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { AccessControl } from '@lib/auth/access';
import type { EventState } from '@lib/event';

/**
 * Active scheduled shift instance for an event.
 */
interface VolunteerAccessShift {
    scheduleId: number;
    userId: number;
    shiftId: number;
    shiftTeamId: number;
    activityId?: number;
    startMs: number;
    endMs: number;
}

/**
 * Enabled team participating in the event.
 */
interface VolunteerAccessTeam {
    id: number;
    slug: string;
    enableDutyBook?: boolean;
}

/**
 * Accepted volunteer participation in an event team.
 */
interface VolunteerAccessParticipation {
    userId: number;
    teamId: number;
    roleId?: number;
    isLeader: boolean;
}

/**
 * Input snapshot required to construct a `VolunteerAccess` policy for a single viewer and event.
 */
export interface VolunteerAccessParams {
    /**
     * Signed-in viewer's user ID.
     */
    viewerUserId: number;

    /**
     * Unique slug of the event being evaluated, used for scoped `AccessControl` checks.
     */
    eventSlug: string;

    /**
     * Permission evaluator for the signed-in viewer.
     */
    access: AccessControl;

    /**
     * Teams enabled for this event (`events_teams.enable_team = 1`, non-deleted).
     */
    teams: readonly VolunteerAccessTeam[];

    /**
     * Directional standing team visibility edges (`teamId -> visibleTeamIds`) configured under
     * `/admin/organisation/structure/`. Non-transitive: only direct 1-hop edges are applied.
     */
    teamVisibility: ReadonlyMap<number, ReadonlySet<number>>;

    /**
     * Accepted participations (`users_events`) for this event.
     */
    participations: readonly VolunteerAccessParticipation[];

    /**
     * Active scheduled shift instances (`schedule` joined with `shifts`) for this event.
     */
    shifts: readonly VolunteerAccessShift[];
}

/**
 * Capability decision returned for a visible target volunteer.
 */
export type VolunteerAccessResult =
    | {
        level: 'shared-shift';
        isSelf: false;
        sharedTeamIds: ReadonlySet<number>;
        canEditAvatar: boolean;
        canViewPhoneNumber: boolean;
      }
    | {
        level: 'full';
        isSelf: boolean;
        visibleTeamIds: ReadonlySet<number>;
        canEditAvatar: boolean;
        canViewPhoneNumber: boolean;
        readableNoteTeamIds: ReadonlySet<number>;
        editableNoteTeamIds: ReadonlySet<number>;
      };

/**
 * Deciding unit for volunteer, team, and shift visibility in the schedule portal.
 *
 * Constructed from a shared event snapshot and the signed-in viewer's identity/permissions, this
 * class precomputes visibility indexes in O(N) so all directory, roster, profile, event, handoff,
 * search, and Server Action checks evaluate synchronously and consistently.
 */
export class VolunteerAccess {
    #viewerUserId: number;
    #eventSlug: string;
    #access: AccessControl;
    #canAccessAllKnowledge: boolean;
    #canManageAvatars: boolean;

    #teamSlugById = new Map<number, string>();
    #teamIdBySlug = new Map<string, number>();

    #memberTeams = new Set<number>();
    #visibleTeams = new Set<number>();
    #dutyBookTeams = new Set<number>();
    #unrestrictedDutyBookTeams = new Set<number>();
    #readableNoteTeams = new Set<number>();
    #editableNoteTeams = new Set<number>();

    #participationsByUser = new Map<number, VolunteerAccessParticipation[]>();
    #shiftsById = new Map<number, VolunteerAccessShift>();
    #coShiftTeamIdsByUser = new Map<number, Set<number>>();
    #coShiftScheduleIds = new Set<number>();

    /**
     * Constructs an empty, fail-closed `VolunteerAccess` policy when event operational state is
     * unavailable.
     */
    static empty(
        eventSlug: string, viewerUserId: number, access: AccessControl): VolunteerAccess
    {
        return new VolunteerAccess({
            viewerUserId,
            eventSlug,
            access,
            teams: [],
            teamVisibility: new Map(),
            participations: [],
            shifts: [],
        });
    }

    /**
     * Constructs a `VolunteerAccess` policy directly from an in-memory `EventState` snapshot,
     * issuing no database queries.
     */
    static fromEventState(
        eventState: EventState, viewerUserId: number, access: AccessControl): VolunteerAccess
    {
        const teams = eventState.volunteers.getTeams().map(team => ({
            id: team.id,
            slug: team.slug,
            enableDutyBook: team.enableDutyBook,
        }));

        const participations: VolunteerAccessParticipation[] = [];
        for (const volunteer of eventState.volunteers.getVolunteers()) {
            for (const participation of volunteer.participations) {
                const role = eventState.volunteers.getRole(participation.roleId);
                participations.push({
                    userId: volunteer.id,
                    teamId: participation.teamId,
                    roleId: participation.roleId,
                    isLeader: role?.isLeader ?? false,
                });
            }
        }

        const shifts = eventState.shifts.getAllAssignments().map(assignment => ({
            scheduleId: assignment.id,
            userId: assignment.userId,
            shiftId: assignment.shiftId,
            shiftTeamId: assignment.teamId,
            activityId: assignment.activityId,
            startMs: assignment.startMs,
            endMs: assignment.endMs,
        }));

        return new VolunteerAccess({
            viewerUserId,
            eventSlug: eventState.eventSlug,
            access,
            teams,
            teamVisibility: eventState.volunteers.getTeamVisibility(),
            participations,
            shifts,
        });
    }

    constructor(params: VolunteerAccessParams) {
        this.#viewerUserId = params.viewerUserId;
        this.#eventSlug = params.eventSlug;
        this.#access = params.access;
        this.#canAccessAllKnowledge =
            params.access.can('event.knowledge', { event: this.#eventSlug });
        this.#canManageAvatars = params.access.can('organisation.avatars');

        for (const team of params.teams) {
            this.#teamSlugById.set(team.id, team.slug);
            this.#teamIdBySlug.set(team.slug, team.id);

            const scope = { event: this.#eventSlug, team: team.slug };
            if (team.enableDutyBook && this.#access.can('event.duty-book', 'read', scope))
                this.#unrestrictedDutyBookTeams.add(team.id);
            if (this.#access.can('volunteers.participation', 'read', scope))
                this.#readableNoteTeams.add(team.id);
            if (this.#access.can('volunteers.participation', 'update', scope))
                this.#editableNoteTeams.add(team.id);
        }

        for (const participation of params.participations) {
            if (!this.#teamSlugById.has(participation.teamId))
                continue;  // ignore participations in disabled or deleted teams

            let entries = this.#participationsByUser.get(participation.userId);
            if (!entries) {
                entries = [];
                this.#participationsByUser.set(participation.userId, entries);
            }

            entries.push(participation);

            if (participation.userId === this.#viewerUserId)
                this.#memberTeams.add(participation.teamId);
        }

        for (const team of params.teams) {
            if (team.enableDutyBook &&
                (this.#memberTeams.has(team.id) || this.#unrestrictedDutyBookTeams.has(team.id)))
            {
                this.#dutyBookTeams.add(team.id);
            }
        }

        this.#computeVisibleTeams(params.teams, params.teamVisibility);
        this.#indexShifts(params.shifts);
    }

    /**
     * Returns whether the signed-in viewer is an accepted member of `team` (ID or slug).
     */
    isMemberTeam(team: number | string): boolean {
        const teamId = this.#resolveTeamId(team);
        return teamId !== undefined && this.#memberTeams.has(teamId);
    }

    /**
     * Returns whether `team` (ID or slug) is visible to the signed-in viewer in directory views.
     */
    canSeeTeam(team: number | string): boolean {
        const teamId = this.#resolveTeamId(team);
        return teamId !== undefined && this.#visibleTeams.has(teamId);
    }

    /**
     * Evaluates visibility and field-level permissions for `targetUserId`. Returns `undefined` when
     * the volunteer does not participate in an enabled team or is not visible to the viewer.
     */
    queryVolunteer(targetUserId: number): VolunteerAccessResult | undefined {
        const participations = this.#participationsByUser.get(targetUserId);
        if (!participations?.length)
            return undefined;

        const isSelf = targetUserId === this.#viewerUserId;
        const visibleTeamIds = new Set<number>();

        for (const participation of participations) {
            if (isSelf || this.#visibleTeams.has(participation.teamId))
                visibleTeamIds.add(participation.teamId);
        }

        if (visibleTeamIds.size > 0)
            return this.#buildFullAccessResult(isSelf, participations, visibleTeamIds);

        const sharedTeamIds = this.#coShiftTeamIdsByUser.get(targetUserId);
        if (sharedTeamIds) {
            return {
                level: 'shared-shift',
                isSelf: false,
                sharedTeamIds,
                canEditAvatar: this.#canManageAvatars,
                canViewPhoneNumber: participations.some(participation =>
                    participation.isLeader && sharedTeamIds.has(participation.teamId)),
            };
        }

        return undefined;
    }

    /**
     * Returns whether the signed-in viewer can access the Duty Book for `team` (ID or slug).
     */
    canSeeDutyBook(team: number | string): boolean {
        const teamId = this.#resolveTeamId(team);
        return teamId !== undefined && this.#dutyBookTeams.has(teamId);
    }

    /**
     * Returns whether the signed-in viewer can read hidden Duty Book entries for `team` (ID or
     * slug), granted via `event.duty-book` read permission.
     */
    canReadHiddenDutyBook(team: number | string): boolean {
        const teamId = this.#resolveTeamId(team);
        return teamId !== undefined && this.#unrestrictedDutyBookTeams.has(teamId);
    }

    /**
     * Returns whether the signed-in viewer can access a Knowledge Base category restricted to the
     * given role and/or team IDs (stored as stringified numeric identifiers).
     */
    canSeeKnowledgeCategory(
        category: { roles: readonly string[]; teams: readonly string[] }): boolean
    {
        if (!category.roles.length && !category.teams.length)
            return true;

        if (this.#canAccessAllKnowledge)
            return true;

        const participations = this.#participationsByUser.get(this.#viewerUserId);
        if (!participations?.length)
            return false;

        return participations.some(participation => {
            if (category.roles.length > 0 && !category.roles.includes(`${participation.roleId}`))
                return false;

            if (category.teams.length > 0 && !category.teams.includes(`${participation.teamId}`))
                return false;

            return true;
        });
    }

    /**
     * Returns whether the scheduled shift identified by `scheduleId` is visible to the viewer.
     */
    canSeeShift(scheduleId: number): boolean {
        const shift = this.#shiftsById.get(scheduleId);
        if (!shift)
            return false;

        if (shift.userId === this.#viewerUserId)
            return true;

        if (this.#coShiftScheduleIds.has(scheduleId))
            return true;

        const participations = this.#participationsByUser.get(shift.userId);
        if (!participations?.some(participation => this.#visibleTeams.has(participation.teamId)))
            return false;

        if (this.#visibleTeams.has(shift.shiftTeamId))
            return true;

        // Hide shifts owned by a hidden team that the volunteer actually belongs to (multi-team
        // isolation), while preserving cross-team shifts onto which a volunteer was borrowed.
        return !participations.some(participation => participation.teamId === shift.shiftTeamId);
    }

    #indexShifts(shifts: readonly VolunteerAccessShift[]): void {
        const viewerShifts: VolunteerAccessShift[] = [];
        const otherByShiftId = new Map<number, VolunteerAccessShift[]>();
        const otherByActivityId = new Map<number, VolunteerAccessShift[]>();

        for (const shift of shifts) {
            this.#shiftsById.set(shift.scheduleId, shift);

            if (shift.userId === this.#viewerUserId) {
                viewerShifts.push(shift);
                continue;
            }
            if (!this.#participationsByUser.has(shift.userId))
                continue;

            let shiftGroup = otherByShiftId.get(shift.shiftId);
            if (!shiftGroup) {
                shiftGroup = [];
                otherByShiftId.set(shift.shiftId, shiftGroup);
            }
            shiftGroup.push(shift);

            if (shift.activityId !== undefined) {
                let activityGroup = otherByActivityId.get(shift.activityId);
                if (!activityGroup) {
                    activityGroup = [];
                    otherByActivityId.set(shift.activityId, activityGroup);
                }
                activityGroup.push(shift);
            }
        }

        for (const viewerShift of viewerShifts) {
            const candidates = [
                ...(otherByShiftId.get(viewerShift.shiftId) ?? []),
                ...(viewerShift.activityId !== undefined
                    ? (otherByActivityId.get(viewerShift.activityId) ?? [])
                    : []),
            ];

            for (const otherShift of candidates) {
                if (otherShift.startMs > viewerShift.endMs ||
                    viewerShift.startMs > otherShift.endMs)
                {
                    continue;
                }

                this.#coShiftScheduleIds.add(otherShift.scheduleId);

                let colleagueTeams = this.#coShiftTeamIdsByUser.get(otherShift.userId);
                if (!colleagueTeams) {
                    colleagueTeams = new Set();
                    this.#coShiftTeamIdsByUser.set(otherShift.userId, colleagueTeams);
                }
                colleagueTeams.add(otherShift.shiftTeamId);
            }
        }
    }

    #resolveTeamId(team: number | string): number | undefined {
        return typeof team === 'number'
            ? (this.#teamSlugById.has(team) ? team : undefined)
            : this.#teamIdBySlug.get(team);
    }

    #computeVisibleTeams(
        teams: readonly VolunteerAccessTeam[],
        teamVisibility: ReadonlyMap<number, ReadonlySet<number>>): void
    {
        for (const teamId of this.#memberTeams) {
            this.#visibleTeams.add(teamId);

            const targets = teamVisibility.get(teamId);
            if (!targets)
                continue;

            for (const targetTeamId of targets) {
                if (this.#teamSlugById.has(targetTeamId))
                    this.#visibleTeams.add(targetTeamId);
            }
        }

        // TODO: Align privileged team-level visibility consistently across the admin event menu and
        // the volunteer schedule portal.
        for (const team of teams) {
            if (this.#visibleTeams.has(team.id))
                continue;

            const scope = { event: this.#eventSlug, team: team.slug };
            if (this.#access.can('volunteers.participation', 'read', scope) ||
                this.#access.can('volunteers.schedules', 'read', scope))
            {
                this.#visibleTeams.add(team.id);
            }
        }
    }

    #buildFullAccessResult(
        isSelf: boolean,
        participations: readonly VolunteerAccessParticipation[],
        visibleTeamIds: ReadonlySet<number>): VolunteerAccessResult
    {
        const readableNoteTeamIds = new Set<number>();
        const editableNoteTeamIds = new Set<number>();
        let isVisibleLeader = false;

        for (const participation of participations) {
            if (!visibleTeamIds.has(participation.teamId))
                continue;

            if (participation.isLeader)
                isVisibleLeader = true;

            if (this.#readableNoteTeams.has(participation.teamId))
                readableNoteTeamIds.add(participation.teamId);

            if (this.#editableNoteTeams.has(participation.teamId))
                editableNoteTeamIds.add(participation.teamId);
        }

        return {
            level: 'full',
            isSelf,
            visibleTeamIds,
            canEditAvatar: isSelf || this.#canManageAvatars,
            canViewPhoneNumber: isSelf || isVisibleLeader || readableNoteTeamIds.size > 0,
            readableNoteTeamIds,
            editableNoteTeamIds,
        };
    }
}
