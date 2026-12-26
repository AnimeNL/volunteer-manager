// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShiftAssignment, EventState, EventTeam, EventVolunteer } from '@lib/event';
import type { OverviewTeamSummary } from './overviewTeamSummaries';
import type { VolunteerAccess } from '../lib/access';
import { buildOverviewTeamSummaries } from './overviewTeamSummaries';
import { formatDate } from '@lib/Temporal';
import { toEventTime } from '../lib/programTime';

const kUpcomingLookaheadMs = 60 * 60 * 1000;
const kMinuteMs = 60 * 1000;

interface OverviewBackupVolunteer {
    avatar?: string;
    firstName: string;
    id: number;
    name: string;
    teamColourDark: string;
    teamColourLight: string;
    teamName: string;
    until: string;
}

interface OverviewUpcomingBackupVolunteer extends OverviewBackupVolunteer {
    from: string;
    minutesUntil: number;
}

/** Resolved active and upcoming backup volunteer data for the overview page. */
export interface OverviewBackupData {
    active: OverviewBackupVolunteer[];
    teams: OverviewTeamSummary[];
    upcoming: OverviewUpcomingBackupVolunteer[];
}

interface OverviewBackupContext {
    currentTime: Temporal.ZonedDateTime;
    eventState?: EventState;
    volunteers: VolunteerAccess;
}

interface UpcomingCandidate {
    startMs: number;
    teamId: number;
    volunteer: OverviewUpcomingBackupVolunteer;
}

/**
 * Selects currently active and next upcoming backup volunteers visible to the signed-in viewer
 * from an in-memory `EventState` snapshot.
 */
export class OverviewBackupSelector {
    readonly #eventState?: EventState;
    readonly #nowMs: number;
    readonly #volunteers: VolunteerAccess;

    constructor(context: OverviewBackupContext) {
        this.#eventState = context.eventState;
        this.#nowMs = context.currentTime.epochMilliseconds;
        this.#volunteers = context.volunteers;
    }

    /** Computes active and next-handover backup volunteers, or `undefined` when none apply. */
    select(): OverviewBackupData | undefined {
        if (!this.#eventState || !this.#volunteers.hasLeadTeams())
            return undefined;

        const leadTeams = this.#volunteers.getLeadTeams();
        const active: OverviewBackupVolunteer[] = [];
        const activeTeamIds: number[] = [];
        let earliestStartMs = Infinity;
        let earliestWave: UpcomingCandidate[] = [];

        for (const team of leadTeams) {
            const { activeByUser, futureByUser } = this.#collectTeamAssignments(team.id);
            for (const [ userId, endMs ] of activeByUser) {
                const entry = this.#buildVolunteer(userId, team, endMs);
                if (entry) {
                    active.push(entry);
                    activeTeamIds.push(team.id);
                }
            }

            const teamWave = this.#projectUpcomingWave(
                team, futureByUser, activeByUser, earliestStartMs);
            if (!teamWave)
                continue;
            if (teamWave.startMs < earliestStartMs) {
                earliestStartMs = teamWave.startMs;
                earliestWave = teamWave.candidates;
            } else {
                earliestWave.push(...teamWave.candidates);
            }
        }

        if (!active.length && !earliestWave.length)
            return undefined;

        const teams = buildOverviewTeamSummaries(
            leadTeams,
            active.length > 0 ? activeTeamIds : earliestWave.map(candidate => candidate.teamId));

        active.sort(OverviewBackupSelector.#compareVolunteers);
        const upcoming = earliestWave
            .map(candidate => candidate.volunteer)
            .sort(OverviewBackupSelector.#compareVolunteers);

        return { active, teams, upcoming };
    }

    #buildVolunteer(
        userId: number,
        team: EventTeam,
        endMs: number): OverviewBackupVolunteer | undefined
    {
        const eventState = this.#eventState!;
        const volunteer: EventVolunteer | undefined = eventState.volunteers.getVolunteer(userId);
        if (!volunteer)
            return undefined;

        return {
            avatar: volunteer.avatar,
            firstName: volunteer.firstName,
            id: volunteer.id,
            name: volunteer.name,
            teamColourDark: team.colourDark,
            teamColourLight: team.colourLight,
            teamName: team.name,
            until: formatDate(toEventTime(endMs, eventState.timeZone), 'HH:mm'),
        };
    }

    #collectTeamAssignments(teamId: number): {
        activeByUser: Map<number, number>;
        futureByUser: Map<number, EventShiftAssignment[]>;
    } {
        const eventState = this.#eventState!;
        const backupShifts = eventState.shifts.getShifts({ teamId })
            .filter(shift => shift.isBackup);
        const activeByUser = new Map<number, number>();
        const futureByUser = new Map<number, EventShiftAssignment[]>();

        for (const shift of backupShifts) {
            for (const assignment of eventState.shifts.getAssignmentsForShift(shift.id)) {
                if (!this.#volunteers.canSeeShift(assignment.id) || assignment.endMs <= this.#nowMs)
                    continue;

                if (assignment.startMs <= this.#nowMs) {
                    const existingEnd = activeByUser.get(assignment.userId) ?? 0;
                    if (assignment.endMs > existingEnd)
                        activeByUser.set(assignment.userId, assignment.endMs);
                } else if (assignment.startMs - this.#nowMs <= kUpcomingLookaheadMs) {
                    const list = futureByUser.get(assignment.userId) ?? [];
                    list.push(assignment);
                    futureByUser.set(assignment.userId, list);
                }
            }
        }

        // Merge contiguous back-to-back backup shifts for an already-active volunteer so they are
        // not falsely flagged as ending soon and repeated under "Up next".
        for (const [ userId, initialEndMs ] of activeByUser) {
            const future = futureByUser.get(userId);
            if (!future?.length)
                continue;

            future.sort((lhs, rhs) => lhs.startMs - rhs.startMs);
            let extendedEndMs = initialEndMs;
            for (const next of future) {
                if (next.startMs <= extendedEndMs && next.endMs > extendedEndMs)
                    extendedEndMs = next.endMs;
            }
            activeByUser.set(userId, extendedEndMs);
        }

        return { activeByUser, futureByUser };
    }

    #projectUpcomingWave(
        team: EventTeam,
        futureByUser: ReadonlyMap<number, EventShiftAssignment[]>,
        activeByUser: ReadonlyMap<number, number>,
        currentEarliestMs: number): { candidates: UpcomingCandidate[]; startMs: number } | undefined
    {
        const eventState = this.#eventState!;
        let earliestStartMs = currentEarliestMs;
        const byUser = new Map<number, EventShiftAssignment>();

        for (const list of futureByUser.values()) {
            for (const assignment of list) {
                const activeEndMs = activeByUser.get(assignment.userId);
                if ((activeEndMs !== undefined && assignment.startMs <= activeEndMs) ||
                    assignment.startMs > earliestStartMs)
                    continue;

                if (assignment.startMs < earliestStartMs) {
                    earliestStartMs = assignment.startMs;
                    byUser.clear();
                }

                const existing = byUser.get(assignment.userId);
                if (!existing || assignment.endMs > existing.endMs)
                    byUser.set(assignment.userId, assignment);
            }
        }

        if (!byUser.size)
            return undefined;

        const candidates: UpcomingCandidate[] = [];
        for (const assignment of byUser.values()) {
            const base = this.#buildVolunteer(assignment.userId, team, assignment.endMs);
            if (!base)
                continue;

            candidates.push({
                startMs: assignment.startMs,
                teamId: team.id,
                volunteer: {
                    ...base,
                    from: formatDate(toEventTime(assignment.startMs, eventState.timeZone), 'HH:mm'),
                    minutesUntil: Math.max(
                        1, Math.ceil((assignment.startMs - this.#nowMs) / kMinuteMs)),
                },
            });
        }

        return candidates.length ? { candidates, startMs: earliestStartMs } : undefined;
    }

    static #compareVolunteers(
        lhs: OverviewBackupVolunteer,
        rhs: OverviewBackupVolunteer): number
    {
        return lhs.firstName.localeCompare(rhs.firstName) || lhs.name.localeCompare(rhs.name);
    }
}
