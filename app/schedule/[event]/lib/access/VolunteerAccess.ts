// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { AccessControl } from '@lib/auth/access';
import type { EventState, EventTeam, EventVolunteerParticipation } from '@lib/event';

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
 * Constructed from a shared `EventState` snapshot and the signed-in viewer's identity/permissions,
 * this class precomputes team-level visibility sets in O(T) and computes co-shift visibility
 * lazily so all directory, roster, profile, event, handoff, search, and Server Action checks
 * evaluate synchronously and consistently.
 */
export class VolunteerAccess {
    #eventState: EventState | undefined;
    #viewerUserId: number;
    #canAccessAllKnowledge: boolean;
    #canManageAvatars: boolean;

    #memberTeams = new Set<number>();
    #visibleTeams = new Set<number>();
    #dutyBookTeams = new Set<number>();
    #unrestrictedDutyBookTeams = new Set<number>();
    #readableNoteTeams = new Set<number>();
    #editableNoteTeams = new Set<number>();

    #coShiftIndexed = false;
    #coShiftTeamIdsByUser = new Map<number, Set<number>>();
    #coShiftScheduleIds = new Set<number>();

    constructor(
        eventState: EventState | undefined,
        viewerUserId: number,
        access: AccessControl,
        eventSlug = eventState?.eventSlug ?? '')
    {
        this.#eventState = eventState;
        this.#viewerUserId = viewerUserId;
        this.#canAccessAllKnowledge = access.can('event.knowledge', { event: eventSlug });
        this.#canManageAvatars = access.can('organisation.avatars');

        if (!eventState)
            return;

        const viewer = eventState.volunteers.getVolunteer(viewerUserId);
        const teamVisibility = eventState.volunteers.getTeamVisibility();
        for (const participation of viewer?.participations ?? []) {
            this.#memberTeams.add(participation.teamId);
            this.#visibleTeams.add(participation.teamId);
            for (const targetTeamId of teamVisibility.get(participation.teamId) ?? []) {
                if (eventState.volunteers.getTeam(targetTeamId))
                    this.#visibleTeams.add(targetTeamId);
            }
        }

        // TODO: Align privileged team-level visibility consistently across the admin event menu and
        // the volunteer schedule portal.
        for (const team of eventState.volunteers.getTeams()) {
            const scope = { event: eventSlug, team: team.slug };
            const canReadNotes = access.can('volunteers.participation', 'read', scope);
            if (canReadNotes)
                this.#readableNoteTeams.add(team.id);
            if (access.can('volunteers.participation', 'update', scope))
                this.#editableNoteTeams.add(team.id);
            if (canReadNotes || access.can('volunteers.schedules', 'read', scope))
                this.#visibleTeams.add(team.id);

            if (team.enableDutyBook) {
                const canReadDutyBook = access.can('event.duty-book', 'read', scope);
                if (canReadDutyBook)
                    this.#unrestrictedDutyBookTeams.add(team.id);
                if (this.#memberTeams.has(team.id) || canReadDutyBook)
                    this.#dutyBookTeams.add(team.id);
            }
        }
    }

    /** Returns whether the signed-in viewer is an accepted member of `team` (ID or slug). */
    isMemberTeam(team: number | string): boolean {
        return this.#hasTeam(this.#memberTeams, team);
    }

    /** Returns whether `team` (ID or slug) is visible in directory views. */
    canSeeTeam(team: number | string): boolean {
        return this.#hasTeam(this.#visibleTeams, team);
    }

    /**
     * Returns whether the signed-in viewer is a lead for `team` (ID or slug), defined as having
     * visibility of the team in the schedule portal and `volunteers.participation` read permission.
     */
    isTeamLead(team: number | string): boolean {
        return this.#hasTeam(this.#readableNoteTeams, team);
    }

    /** Returns whether the viewer leads at least one enabled team in the event. */
    hasLeadTeams(): boolean {
        return this.#readableNoteTeams.size > 0;
    }

    /**
     * Returns all enabled teams for which the signed-in viewer is a lead, ordered with the
     * viewer's own member teams first and alphabetically within each group.
     */
    getLeadTeams(): EventTeam[] {
        return (this.#eventState?.volunteers.getTeams() ?? [])
            .filter(team => this.#readableNoteTeams.has(team.id))
            .sort((lhs, rhs) =>
                Number(this.#memberTeams.has(rhs.id)) - Number(this.#memberTeams.has(lhs.id)) ||
                lhs.name.localeCompare(rhs.name));
    }

    /**
     * Evaluates visibility and field-level permissions for `targetUserId`. Returns `undefined` when
     * the volunteer does not participate in an enabled team or is not visible to the viewer.
     */
    queryVolunteer(targetUserId: number): VolunteerAccessResult | undefined {
        const volunteer = this.#eventState?.volunteers.getVolunteer(targetUserId);
        if (!volunteer?.participations.length)
            return undefined;

        const isSelf = targetUserId === this.#viewerUserId;
        const visibleTeamIds = new Set<number>();
        for (const participation of volunteer.participations) {
            if (isSelf || this.#visibleTeams.has(participation.teamId))
                visibleTeamIds.add(participation.teamId);
        }

        if (visibleTeamIds.size > 0)
            return this.#buildFullAccessResult(isSelf, volunteer.participations, visibleTeamIds);

        this.#ensureCoShiftsIndexed();

        const sharedTeamIds = this.#coShiftTeamIdsByUser.get(targetUserId);
        if (!sharedTeamIds)
            return undefined;

        return {
            level: 'shared-shift',
            isSelf: false,
            sharedTeamIds,
            canEditAvatar: this.#canManageAvatars,
            canViewPhoneNumber: volunteer.participations.some(
                p => this.#isLeader(p.roleId) && sharedTeamIds.has(p.teamId)),
        };
    }

    /** Returns whether the signed-in viewer can access the Duty Book for `team` (ID or slug). */
    canSeeDutyBook(team: number | string): boolean {
        return this.#hasTeam(this.#dutyBookTeams, team);
    }

    /**
     * Returns whether the signed-in viewer can read hidden Duty Book entries for `team` (ID or
     * slug), granted via `event.duty-book` read permission.
     */
    canReadHiddenDutyBook(team: number | string): boolean {
        return this.#hasTeam(this.#unrestrictedDutyBookTeams, team);
    }

    /**
     * Returns whether the signed-in viewer can access a Knowledge Base category restricted to the
     * given role and/or team IDs (stored as stringified numeric identifiers).
     */
    canSeeKnowledgeCategory(
        category: { roles: readonly string[]; teams: readonly string[] }): boolean
    {
        if ((!category.roles.length && !category.teams.length) || this.#canAccessAllKnowledge)
            return true;

        const viewer = this.#eventState?.volunteers.getVolunteer(this.#viewerUserId);
        return viewer?.participations.some(p =>
            (!category.roles.length || category.roles.includes(`${p.roleId}`)) &&
            (!category.teams.length || category.teams.includes(`${p.teamId}`))) ?? false;
    }

    /**
     * Returns whether `activityId` in the event's schedule programme is visible to the viewer.
     * Real programme activities are always visible; synthetic shift activities require visibility
     * of at least one scheduled assignment on that activity.
     */
    canSeeActivity(activityId: number): boolean {
        const program = this.#eventState?.scheduleProgram;
        if (!program?.isSyntheticActivity(activityId))
            return true;

        return program.getAssignmentsForActivity(activityId).some(
            assignment => this.canSeeShift(assignment.id));
    }

    /** Returns whether the scheduled shift identified by `scheduleId` is visible to the viewer. */
    canSeeShift(scheduleId: number): boolean {
        const shift = this.#eventState?.shifts.getAssignment(scheduleId);
        if (!shift)
            return false;

        if (shift.userId === this.#viewerUserId)
            return true;

        const volunteer = this.#eventState?.volunteers.getVolunteer(shift.userId);
        if (volunteer?.participations.some(p => this.#visibleTeams.has(p.teamId)) &&
            (this.#visibleTeams.has(shift.teamId) ||
                !volunteer.participations.some(p => p.teamId === shift.teamId)))
        {
            return true;
        }

        this.#ensureCoShiftsIndexed();
        return this.#coShiftScheduleIds.has(scheduleId);
    }

    #hasTeam(set: ReadonlySet<number>, team: number | string): boolean {
        const teamId = this.#eventState?.volunteers.getTeam(team)?.id;
        return teamId !== undefined && set.has(teamId);
    }

    #isLeader(roleId: number): boolean {
        return this.#eventState?.volunteers.getRole(roleId)?.isLeader ?? false;
    }

    #ensureCoShiftsIndexed(): void {
        if (this.#coShiftIndexed || !this.#eventState)
            return;

        this.#coShiftIndexed = true;
        const { shifts, volunteers } = this.#eventState;

        for (const viewerShift of shifts.getAssignmentsForVolunteer(this.#viewerUserId)) {
            if (shifts.getShift(viewerShift.shiftId)?.hideColleagues)
                continue;

            for (const other of shifts.getTouchingOrOverlappingAssignments(viewerShift)) {
                if (shifts.getShift(other.shiftId)?.hideColleagues ||
                    !volunteers.getVolunteer(other.userId))
                {
                    continue;
                }

                this.#coShiftScheduleIds.add(other.id);
                let colleagueTeams = this.#coShiftTeamIdsByUser.get(other.userId);
                if (!colleagueTeams) {
                    colleagueTeams = new Set();
                    this.#coShiftTeamIdsByUser.set(other.userId, colleagueTeams);
                }
                colleagueTeams.add(other.teamId);
            }
        }
    }

    #buildFullAccessResult(
        isSelf: boolean,
        participations: readonly EventVolunteerParticipation[],
        visibleTeamIds: ReadonlySet<number>): VolunteerAccessResult
    {
        const readableNoteTeamIds = new Set<number>();
        const editableNoteTeamIds = new Set<number>();
        let isVisibleLeader = false;

        for (const participation of participations) {
            if (!visibleTeamIds.has(participation.teamId))
                continue;
            if (this.#isLeader(participation.roleId))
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
