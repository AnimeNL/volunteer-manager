// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import Alert from '@mui/material/Alert';
import HistoryIcon from '@mui/icons-material/History';

import { ExpandableSection } from '@app/admin/components/ExpandableSection';
import { ScheduleContextImpl } from './ScheduleContext';
import { ScheduleHistoryTable } from './ScheduleHistoryTable';
import { ScheduleImpl } from './ScheduleImpl';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { readSetting } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import { scheduleHistoryDataSource } from './ScheduleHistoryDataSource';

/**
 * Data validation type for user-specific section expand settings.
 */
const kExpandSection = z.record(z.string(), z.boolean());

/**
 * The Schedule page enables leads to build the comprehensive schedules defining where volunteers
 * will be helping out throughout the event. This is one of the most complex pages in our app, which
 * relies on the timeline component as well as data from many different sources.
 */
export default async function EventTeamSchedulePage(
    props: PageProps<'/admin/events/[event]/[team]/schedule'>)
{
    const { access, event, team, user } = await requireAuthenticationWithEventAndTeam(props, {
        permission: 'volunteers.schedules',
        operation: 'read',
    });

    if (!team.flags.enableScheduling)
        notFound();

    const [ shiftOffersEnabled, userSettings ] = await Promise.all([
        readSetting('schedule-enable-shift-offers'),
        readUserSettings(user.id, [
            'user-admin-schedule-date',
            'user-admin-schedule-expand-sections',
            'user-admin-schedule-expand-history',
            'user-admin-schedule-expand-warnings',
            'user-admin-schedule-highlight-shifts',
            'user-admin-schedule-inclusive-shifts',
            'user-admin-schedule-mute-notifications',
        ]),
    ]);

    const defaultContext = {
        date: userSettings['user-admin-schedule-date'],
        highlightedShifts: userSettings['user-admin-schedule-highlight-shifts'],
        inclusiveShifts: userSettings['user-admin-schedule-inclusive-shifts'] ?? false,
        muteNotifications: userSettings['user-admin-schedule-mute-notifications'] ?? false,
    };

    const readOnly =
        !access.can('volunteers.schedules', 'update', { event: event.slug, team: team.slug });

    let sections: z.infer<typeof kExpandSection> = {};
    try {
        const unverifiedSections =
            JSON.parse(userSettings['user-admin-schedule-expand-sections'] ?? '{}');

        // Only populate the `settings` when it's both valid JSON, and validates per
        // `kExpandSection`. This avoid type violations in runtime.
        sections = kExpandSection.parse(unverifiedSections);

    } catch (error: any) {
        console.warn(`User ${user.id} has invalid section expand configuration`, error);
    }

    // ---------------------------------------------------------------------------------------------

    return (
        <ScheduleContextImpl
            event={{
                shortName: event.shortName,
                slug: event.slug,
                startTime: event.startTime.toString(),
                endTime: event.endTime.toString(),
            }}
            team={{
                slug: team.slug,
                title: team.title,
            }}
            defaultContext={defaultContext}
            readOnly={readOnly}
            shiftOffersEnabled={!!shiftOffersEnabled}>

            { !!readOnly &&
                <Alert severity="warning" variant="outlined">
                    Please ask your Staff member to add you to the scheduling team if you would like
                    to be able to make any changes.
                </Alert> }

            <ScheduleImpl readOnly={readOnly} sections={sections}
                          historyContext={{ event: event.slug, team: team.slug }}
                          historySource={scheduleHistoryDataSource} />

            <ExpandableSection
                defaultExpanded={ !!userSettings['user-admin-schedule-expand-history'] }
                title="Recent changes" icon={ <HistoryIcon color="info" /> }
                setting="user-admin-schedule-expand-history">

                <ScheduleHistoryTable
                    context={{ event: event.slug, team: team.slug }}
                    source={scheduleHistoryDataSource} />

            </ExpandableSection>

            { /* TODO: Add a section displaying warnings */ }

        </ScheduleContextImpl>
    );
}

export const generateMetadata =
    createGenerateMetadataFn('Schedule', { team: 'team' }, { event: 'event' });
