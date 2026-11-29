// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { EventShiftAssignment } from '@lib/event';
import type { NavigationData, NavigationShiftStatus } from './navigationTypes';
import { getEventState } from '@lib/event';
import { getScheduleAccess } from './getScheduleAccess';
import { getScheduleProgram } from './data/scheduleProgram';
import { getVolunteerAccess } from './access';
import { hasKnowledgeBaseAccess } from './data/knowledgeData';
import { readUserSettings } from '@lib/UserSettings';

/**
 * Lookahead window, in milliseconds, for highlighting an upcoming shift in desktop navigation.
 */
export const kUpcomingShiftWindowMs = /* 30 minutes= */ 30 * 60 * 1000;

/**
 * Determines whether `assignments` (sorted by `startMs` ascending) contains an active shift at
 * `nowMs` or an upcoming shift starting within `kUpcomingShiftWindowMs`. Active takes precedence.
 */
export function computeNavigationShiftStatus(
    assignments: readonly Pick<EventShiftAssignment, 'endMs' | 'id' | 'startMs'>[],
    canSeeShift: (assignmentId: number) => boolean,
    nowMs: number): NavigationShiftStatus | undefined
{
    const upcomingCutoffMs = nowMs + kUpcomingShiftWindowMs;

    for (const assignment of assignments) {
        if (assignment.startMs > upcomingCutoffMs)
            break;
        if (assignment.endMs <= nowMs || !canSeeShift(assignment.id))
            continue;

        return assignment.startMs <= nowMs ? 'active' : 'upcoming';
    }

    return undefined;
}

/**
 * Request-cached loader computing all navigation state for `eventSlug`. Shared across both desktop
 * and mobile menus so layout chrome never duplicates queries in the same render.
 */
export const getNavigationData = cache(
    async (eventSlug: string): Promise<NavigationData | undefined> => {
        const scheduleContext = await getScheduleAccess(eventSlug);
        if (!scheduleContext)
            return undefined;

        const { access, currentTime, event, events, user } = scheduleContext;
        const memberTeams = events.get(event.slug);

        const [ eventState, hasKnowledgeBase, userSettings, volunteerAccess ] =
            await Promise.all([
                getEventState(event),
                hasKnowledgeBaseAccess(scheduleContext),
                readUserSettings(user.id, [
                    'user-schedule-expand-duty-book',
                    'user-schedule-expand-events',
                    'user-schedule-expand-volunteers',
                ], /* disableFallback= */ true),
                getVolunteerAccess(scheduleContext),
            ]);

        const nowMs = currentTime.epochMilliseconds;
        const program = eventState ? getScheduleProgram(eventState) : undefined;

        const activeActivitiesByArea = new Map<number, number>();
        if (program) {
            for (const slot of program.getActiveTimeslotsAt(nowMs)) {
                activeActivitiesByArea.set(
                    slot.areaId, (activeActivitiesByArea.get(slot.areaId) ?? 0) + 1);
            }
        }

        const areas = (program?.getAreas() ?? []).map(area => ({
            activeActivities: activeActivitiesByArea.get(area.id) ?? 0,
            id: area.id,
            name: area.name,
        }));

        const shiftStatus = eventState
            ? computeNavigationShiftStatus(
                eventState.shifts.getAssignmentsForVolunteer(user.id),
                assignmentId => volunteerAccess.canSeeShift(assignmentId),
                nowMs)
            : undefined;

        const allTeams = eventState?.volunteers.getTeams() ?? [];

        const dutyBooks = allTeams
            .filter(team =>
                team.enableDutyBook && (
                    memberTeams?.has(team.slug) ||
                    access.can('event.duty-book', 'read', { event: event.slug, team: team.slug })))
            .map(team => ({ name: team.name, team: team.slug }));

        const volunteerTeams = allTeams
            .filter(team =>
                volunteerAccess.canSeeTeam(team.id) &&
                eventState!.volunteers.getVolunteers({ teamId: team.id }).length > 0)
            .map(team => ({ name: team.name, slug: team.slug }));

        const hasHelpRequests = access.can('event.help-requests', { event: event.slug });

        return {
            areas,
            dutyBooks,
            eventSlug: event.slug,
            expandDutyBook: userSettings['user-schedule-expand-duty-book'] ?? false,
            expandEvents: userSettings['user-schedule-expand-events'] ?? true,
            expandVolunteers: userSettings['user-schedule-expand-volunteers'] ?? false,
            hasHelpRequests,
            hasKnowledgeBase,
            shiftStatus,
            volunteerTeams,
        };
    });
