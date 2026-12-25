// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { EventShiftAssignment } from '@lib/event';
import type { NavigationData, NavigationShiftStatus } from '../lib/navigationTypes';
import { DutyBook } from '../duty-book/DutyBook';
import { HelpRequests } from '../help-requests/HelpRequests';
import { countActiveEventsByArea, loadActiveProgramOverview } from '../areas/activeEvents';
import { getScheduleAccess } from '../lib/access';
import { hasKnowledgeBaseAccess } from '../knowledge/knowledgeData';
import { readUserSettings } from '@lib/UserSettings';

/**
 * Lookahead window, in milliseconds, for highlighting an imminent shift with an animated badge.
 */
const kImminentShiftWindowMs = /* 15 minutes= */ 15 * 60 * 1000;

/**
 * Lookahead window, in milliseconds, for highlighting an upcoming shift in schedule navigation.
 */
const kUpcomingShiftWindowMs = /* 30 minutes= */ 30 * 60 * 1000;

/**
 * Determines whether `assignments` (sorted by `startMs` ascending) contains an active shift at
 * `nowMs`, an imminent shift starting within `kImminentShiftWindowMs`, or an upcoming shift
 * starting within `kUpcomingShiftWindowMs`. Active takes precedence over imminent, which takes
 * precedence over upcoming.
 */
function computeNavigationShiftStatus(
    assignments: readonly Pick<EventShiftAssignment, 'endMs' | 'startMs'>[],
    nowMs: number): NavigationShiftStatus | undefined
{
    const imminentCutoffMs = nowMs + kImminentShiftWindowMs;
    const upcomingCutoffMs = nowMs + kUpcomingShiftWindowMs;

    for (const assignment of assignments) {
        if (assignment.startMs > upcomingCutoffMs)
            break;
        if (assignment.endMs <= nowMs)
            continue;

        if (assignment.startMs <= nowMs)
            return 'active';

        return assignment.startMs <= imminentCutoffMs ? 'imminent' : 'upcoming';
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

        const hasDutyBook = (eventState?.volunteers.getTeams() ?? []).some(
            team => volunteerAccess.canSeeDutyBook(team.id));
        const hasHelpRequests = access.can('event.help-requests', { event: event.slug });
        const nowMs = currentTime.epochMilliseconds;
        const program = eventState?.scheduleProgram;

        const [
            activeOverview,
            dutyBookSummary,
            hasKnowledgeBase,
            pendingRequests,
            userSettings,
        ] = await Promise.all([
            loadActiveProgramOverview(program, nowMs),
            hasDutyBook ? new DutyBook(scheduleContext).getUnreadSummary() : undefined,
            hasKnowledgeBaseAccess(scheduleContext),
            hasHelpRequests ? HelpRequests.getPending(event.id) : [],
            readUserSettings(user.id, [
                'user-schedule-expand-events',
            ]),
        ]);

        const activeActivitiesByArea = countActiveEventsByArea(activeOverview);

        const areas = (program?.getAreas() ?? []).map(area => ({
            activeActivities: activeActivitiesByArea.get(area.id) ?? 0,
            id: area.id,
            name: area.name,
        }));

        const shiftStatus = eventState
            ? computeNavigationShiftStatus(
                eventState.shifts.getAssignmentsForVolunteer(user.id), nowMs)
            : undefined;

        return {
            areas,
            eventSlug: event.slug,
            expandEvents: userSettings['user-schedule-expand-events'] ?? true,
            hasDutyBook,
            hasHelpRequests,
            hasKnowledgeBase,
            pendingHelpRequests: pendingRequests.length || undefined,
            shiftStatus,
            unreadDutyBook: dutyBookSummary?.unreadCount || undefined,
        };
    });
