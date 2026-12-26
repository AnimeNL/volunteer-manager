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
import { readSetting } from '@lib/Settings';

/**
 * Allowed URI schemes for the configured emergency contact link.
 */
const kSafeEmergencyHrefPattern = /^(?:tel:|https?:)/i;

/**
 * Validates and trims a configured emergency contact link.
 */
function resolveEmergencyHref(value?: string): string | undefined {
    const trimmed = value?.trim();
    return trimmed && kSafeEmergencyHrefPattern.test(trimmed) ? trimmed : undefined;
}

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
            emergencyPhoneSetting,
            hasKnowledgeBase,
            pendingRequests,
        ] = await Promise.all([
            loadActiveProgramOverview(program, nowMs, volunteerAccess),
            hasDutyBook ? new DutyBook(scheduleContext).getUnreadSummary() : undefined,
            readSetting('schedule-emergency-phone-number'),
            hasKnowledgeBaseAccess(scheduleContext),
            hasHelpRequests ? HelpRequests.getPending(event.id) : [],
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
            emergencyHref: resolveEmergencyHref(emergencyPhoneSetting),
            eventSlug: event.slug,
            hasDutyBook,
            hasHelpRequests,
            hasKnowledgeBase,
            hasMap: Boolean(event.mapUrl),
            pendingHelpRequests: pendingRequests.length || undefined,
            shiftStatus,
            unreadDutyBook: dutyBookSummary?.unreadCount || undefined,
        };
    });
