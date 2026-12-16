// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShiftAssignment, EventState, EventTeam } from '@lib/event';
import type { OverviewTeamSummary } from './OverviewExpandableCard';
import type { VolunteerAccess } from '../lib/access';
import { formatDate } from '@lib/Temporal';
import { toEventTime } from '../lib/programTime';

/**
 * Maximum lookahead window (60 minutes) for upcoming backup volunteers shown in "Up next".
 */
const kUpcomingLookaheadMs = 60 * 60 * 1000;

/**
 * Milliseconds per minute used to compute remaining and lead-time minute counts.
 */
const kMinuteMs = 60 * 1000;

/**
 * Active backup volunteer entry displayed in `<OverviewBackupCard>`.
 */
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

/**
 * Upcoming backup volunteer entry displayed in the "Up next" footer and expanded drawer.
 */
export interface OverviewUpcomingBackupVolunteer extends OverviewBackupVolunteer {
    from: string;
    minutesUntil: number;
}

/**
 * Resolved active and upcoming backup volunteer data for the overview page.
 */
export interface OverviewBackupData {
    active: OverviewBackupVolunteer[];
    teams: OverviewTeamSummary[];
    upcoming: OverviewUpcomingBackupVolunteer[];
}

/**
 * Minimal viewer and event context required to compute overview backup availability.
 */
interface OverviewBackupContext {
    currentTime: Temporal.ZonedDateTime;
    eventState?: EventState;
    volunteers: VolunteerAccess;
}

interface UpcomingCandidate {
    startMs: number;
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

    /**
     * Computes active and next-handover backup volunteers, returning `undefined` when nobody is
     * currently on backup.
     */
    select(): OverviewBackupData | undefined {
        if (!this.#eventState || !this.#volunteers.hasLeadTeams())
            return undefined;

        const active: OverviewBackupVolunteer[] = [];
        const teams: OverviewTeamSummary[] = [];
        const upcomingCandidates: UpcomingCandidate[] = [];

        for (const team of this.#volunteers.getLeadTeams()) {
            const { activeByUser, upcoming } = this.#collectTeamAssignments(team.id);
            const teamActive = this.#projectActiveVolunteers(team, activeByUser);

            if (teamActive.length > 0) {
                active.push(...teamActive);
                teams.push({
                    colourDark: team.colourDark,
                    colourLight: team.colourLight,
                    count: teamActive.length,
                    name: team.name,
                    slug: team.slug,
                });
            }

            upcomingCandidates.push(
                ...this.#projectUpcomingCandidates(team, upcoming, activeByUser));
        }

        const upcoming = this.#selectEarliestWave(upcomingCandidates);
        if (!active.length && !upcoming.length)
            return undefined;

        if (!active.length) {
            const upcomingTeams = new Map<string, OverviewTeamSummary>();
            for (const volunteer of upcoming) {
                const existing = upcomingTeams.get(volunteer.teamName);
                if (existing) {
                    existing.count++;
                } else {
                    const team = this.#eventState.volunteers.getTeams().find(
                        candidate => candidate.name === volunteer.teamName);
                    if (team) {
                        upcomingTeams.set(team.name, {
                            colourDark: team.colourDark,
                            colourLight: team.colourLight,
                            count: 1,
                            name: team.name,
                            slug: team.slug,
                        });
                    }
                }
            }
            teams.push(...upcomingTeams.values());
        }

        active.sort(OverviewBackupSelector.#compareVolunteers);

        return {
            active,
            teams,
            upcoming,
        };
    }

    #collectTeamAssignments(teamId: number): {
        activeByUser: Map<number, number>;
        upcoming: EventShiftAssignment[];
    } {
        const eventState = this.#eventState!;
        const backupShifts = eventState.shifts.getShifts({ teamId }).filter(shift => shift.isBackup);
        const futureByUser = new Map<number, EventShiftAssignment[]>();
        const activeByUser = new Map<number, number>();
        const upcoming: EventShiftAssignment[] = [];

        for (const shift of backupShifts) {
            for (const assignment of eventState.shifts.getAssignmentsForShift(shift.id)) {
                if (!this.#volunteers.canSeeShift(assignment.id) || assignment.endMs <= this.#nowMs)
                    continue;

                if (assignment.startMs <= this.#nowMs) {
                    const existingEnd = activeByUser.get(assignment.userId) ?? 0;
                    if (assignment.endMs > existingEnd)
                        activeByUser.set(assignment.userId, assignment.endMs);
                } else if (assignment.startMs - this.#nowMs <= kUpcomingLookaheadMs) {
                    upcoming.push(assignment);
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

        return { activeByUser, upcoming };
    }

    #projectActiveVolunteers(
        team: EventTeam,
        activeByUser: ReadonlyMap<number, number>): OverviewBackupVolunteer[]
    {
        const eventState = this.#eventState!;
        const result: OverviewBackupVolunteer[] = [];

        for (const [ userId, endMs ] of activeByUser) {
            const volunteer = eventState.volunteers.getVolunteer(userId);
            if (!volunteer)
                continue;

            result.push({
                avatar: volunteer.avatar,
                firstName: volunteer.firstName,
                id: volunteer.id,
                name: volunteer.name,
                teamColourDark: team.colourDark,
                teamColourLight: team.colourLight,
                teamName: team.name,
                until: formatDate(toEventTime(endMs, eventState.timeZone), 'HH:mm'),
            });
        }

        return result;
    }

    #projectUpcomingCandidates(
        team: EventTeam,
        upcoming: readonly EventShiftAssignment[],
        activeByUser: ReadonlyMap<number, number>): UpcomingCandidate[]
    {
        const eventState = this.#eventState!;
        const eligible = upcoming.filter(assignment => {
            const activeEndMs = activeByUser.get(assignment.userId);
            return activeEndMs === undefined || assignment.startMs > activeEndMs;
        });

        if (!eligible.length)
            return [];

        let earliestStartMs = Infinity;
        for (const assignment of eligible) {
            if (assignment.startMs < earliestStartMs)
                earliestStartMs = assignment.startMs;
        }

        const byUser = new Map<number, EventShiftAssignment>();
        for (const assignment of eligible) {
            if (assignment.startMs !== earliestStartMs)
                continue;

            const existing = byUser.get(assignment.userId);
            if (!existing || assignment.endMs > existing.endMs)
                byUser.set(assignment.userId, assignment);
        }

        const candidates: UpcomingCandidate[] = [];
        for (const assignment of byUser.values()) {
            const volunteer = eventState.volunteers.getVolunteer(assignment.userId);
            if (!volunteer)
                continue;

            candidates.push({
                startMs: assignment.startMs,
                volunteer: {
                    avatar: volunteer.avatar,
                    firstName: volunteer.firstName,
                    from: formatDate(toEventTime(assignment.startMs, eventState.timeZone), 'HH:mm'),
                    id: volunteer.id,
                    minutesUntil: Math.max(
                        1, Math.ceil((assignment.startMs - this.#nowMs) / kMinuteMs)),
                    name: volunteer.name,
                    teamColourDark: team.colourDark,
                    teamColourLight: team.colourLight,
                    teamName: team.name,
                    until: formatDate(toEventTime(assignment.endMs, eventState.timeZone), 'HH:mm'),
                },
            });
        }

        return candidates;
    }

    #selectEarliestWave(candidates: readonly UpcomingCandidate[]): OverviewUpcomingBackupVolunteer[] {
        if (!candidates.length)
            return [];

        let earliestStartMs = Infinity;
        for (const candidate of candidates) {
            if (candidate.startMs < earliestStartMs)
                earliestStartMs = candidate.startMs;
        }

        return candidates
            .filter(candidate => candidate.startMs === earliestStartMs)
            .map(candidate => candidate.volunteer)
            .sort(OverviewBackupSelector.#compareVolunteers);
    }

    static #compareVolunteers(
        lhs: OverviewBackupVolunteer,
        rhs: OverviewBackupVolunteer): number
    {
        return lhs.firstName.localeCompare(rhs.firstName) || lhs.name.localeCompare(rhs.name);
    }
}
