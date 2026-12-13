// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { EventShiftAssignment } from '@lib/event';
import type { NavigationData, NavigationShiftStatus } from '../lib/navigationTypes';
import { getPendingHelpRequests } from '../help-requests/helpRequestData';
import { getScheduleAccess } from '../lib/access';
import { hasKnowledgeBaseAccess } from '../knowledge/knowledgeData';
import { readUserSettings } from '@lib/UserSettings';

/**
 * Lookahead window, in milliseconds, for highlighting an upcoming shift in desktop navigation.
 */
const kUpcomingShiftWindowMs = /* 30 minutes= */ 30 * 60 * 1000;

/**
 * Determines whether `assignments` (sorted by `startMs` ascending) contains an active shift at
 * `nowMs` or an upcoming shift starting within `kUpcomingShiftWindowMs`. Active takes precedence.
 */
function computeNavigationShiftStatus(
    assignments: readonly Pick<EventShiftAssignment, 'endMs' | 'startMs'>[],
    nowMs: number): NavigationShiftStatus | undefined
{
    const upcomingCutoffMs = nowMs + kUpcomingShiftWindowMs;

    for (const assignment of assignments) {
        if (assignment.startMs > upcomingCutoffMs)
            break;
        if (assignment.endMs <= nowMs)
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

        const { access, currentTime, event, eventState, user,
            volunteers: volunteerAccess } = scheduleContext;

        const hasHelpRequests = access.can('event.help-requests', { event: event.slug });

        const [ hasKnowledgeBase, pendingRequests, userSettings ] = await Promise.all([
            hasKnowledgeBaseAccess(scheduleContext),
            hasHelpRequests ? getPendingHelpRequests(event.id) : [],
            readUserSettings(user.id, [
                'user-schedule-expand-events',
            ], /* disableFallback= */ true),
        ]);

        const nowMs = currentTime.epochMilliseconds;
        const program = eventState?.scheduleProgram;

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
                eventState.shifts.getAssignmentsForVolunteer(user.id), nowMs)
            : undefined;

        const hasDutyBook = (eventState?.volunteers.getTeams() ?? []).some(
            team => volunteerAccess.canSeeDutyBook(team.id));

        return {
            areas,
            eventSlug: event.slug,
            expandEvents: userSettings['user-schedule-expand-events'] ?? true,
            hasDutyBook,
            hasHelpRequests,
            hasKnowledgeBase,
            pendingHelpRequests: pendingRequests.length || undefined,
            shiftStatus,
        };
    });
