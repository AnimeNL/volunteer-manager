// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CelebrationOutlinedIcon from '@mui/icons-material/CelebrationOutlined';
import DesktopWindowsOutlinedIcon from '@mui/icons-material/DesktopWindowsOutlined';
import GraphicEqIcon from '@mui/icons-material/GraphicEq';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';

import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { SettingSection, type ConfigurableSetting } from './SettingSection';
import { SettingUtilitiesSection } from './SettingUtilitiesSection';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { readSettings, type Setting } from '@lib/Settings';
import { requireAuthentication } from '@lib/auth';

/**
 * The Settings page lists configurable settings part of the AnimeCon Volunteer Manager that are not
 * exposed through other parts of the system.
 */
export default async function SettingsPage() {
    await requireAuthentication('system.internals.settings');

    // The configuration for settings contains the individual settings, the data types, and the
    // default values in case none could be retrieved from the database. The page's content will be
    // dynamically composed based on this configuration.
    const settingsConfiguration: {
        [k: string]: {
            icon: React.ReactNode;
            description: string;
            settings: ConfigurableSetting[];
        };
    } = {
        'General settings': {
            icon: <GraphicEqIcon />,
            description: 'Settings relevant to the entire AnimeCon Volunteer Manager system.',
            settings: [
                {
                    setting: 'integration-logs-retention-days',
                    type: 'number',
                    defaultValue: 0,

                    label: 'Integration logs retention',
                    description:
                        'Number of days for which integration call input and output payloads ' +
                        'should be retained. Set to 0 to disable cleanup.',
                },
                {
                    setting: 'session-cleanup-interval-days',
                    type: 'number',
                    defaultValue: 3,

                    label: 'Expired session cleanup interval',
                    description:
                        'Interval, in days, at which expired user sessions are pruned from the ' +
                        'database. Set to 0 to disable cleanup.',
                },
                {
                    setting: 'system-role-account-user-id',
                    type: 'number',
                    defaultValue: 1,

                    label: 'System Role Account ID',
                    description:
                        'User ID of the account that serves as the Volunteer Manager\'s role ' +
                        'account for e.g. automated outgoing communication.',
                },
                {
                    setting: 'theme-color',
                    type: 'string',
                    defaultValue: '#2196f3',

                    label: 'Theme colour',
                    description:
                        'Default theme colour across the Volunteer Manager. May be overridden by ' +
                        'users in the administration area.',
                },
                {
                    setting: 'web-vitals-reporting',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Web Vitals reporting',
                    description:
                        'When enabled, clients report Core Web Vitals (TTFB, FCP, LCP, INP, CLS) ' +
                        'to the server for performance monitoring.',
                },
            ],
        },
        'Display settings': {
            icon: <DesktopWindowsOutlinedIcon />,
            description: 'Settings relevant to the physical dispalys we distribute on site.',
            settings: [
                {
                    setting: 'display-check-in-rate-seconds',
                    type: 'number',
                    defaultValue: 60,

                    label: 'Check-in interval',
                    description:
                        'Every how many seconds should displays "phone home" for updated ' +
                        'information?',
                },
                {
                    setting: 'display-check-in-rate-help-requested-seconds',
                    type: 'number',
                    defaultValue: 30,

                    label: 'Check-in interval (w/ help request)',
                    description:
                        'Every how many seconds should displays "phone home" when help was ' +
                        'requested?',
                },
                {
                    setting: 'display-confirm-volume-change',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Confirm volume changes',
                    description:
                        'When set, a sound will play to confirm volume changes on the device',
                },
                {
                    setting: 'display-dev-environment-link',
                    type: 'string',
                    defaultValue: '',

                    label: 'Dev environment link',
                    description:
                        'When set, a menu item will be included linking through to this URL',
                },
                {
                    setting: 'display-request-advice',
                    type: 'boolean',
                    defaultValue: true,

                    label: 'Enable requesting advice',
                    description:
                        'When set, Del a Rie advice can be requested directly from the displays',
                },
                {
                    setting: 'display-request-help',
                    type: 'boolean',
                    defaultValue: true,

                    label: 'Enable requesting help',
                    description: 'When set, help can be requested directly from the displays',
                },
                {
                    setting: 'display-max-time-since-check-in-days',
                    type: 'number',
                    defaultValue: 90,

                    label: 'Maximum time since check-in',
                    description:
                        'After how many days of inactivity should we stop considering a display?',
                },
                {
                    setting: 'display-time-offset-seconds',
                    type: 'number',
                    defaultValue: 0,

                    label: 'Time offset (seconds)',
                    description:
                        'Number of seconds to offset time with, to emulate the display at ' +
                        'another point in time',
                },
            ],
        },
        'Event settings': {
            icon: <CelebrationOutlinedIcon />,
            description: 'Settings relevant to event management across the system.',
            settings: [
                {
                    setting: 'availability-max-event-duration-minutes',
                    type: 'number',
                    defaultValue: 180,

                    label: 'Availability - maximum duration',
                    description:
                        'What is the longest event, in minutes, to consider for availability ' +
                        'preferences?',
                },
                {
                    setting: 'availability-time-step-minutes',
                    type: 'number',
                    defaultValue: 15,

                    label: 'Availability - time step',
                    description:
                        'Time step, in minutes, defining granularity of events in availability ' +
                        'exceptions.',
                },
                {
                    setting: 'communication-name-suffix',
                    type: 'string',
                    defaultValue: '',

                    label: 'Communication - sender suffix',
                    description:
                        'Suffix to append after someone\'s full name when sending an e-mail.',
                },
                {
                    setting: 'retention-number-of-events-to-consider',
                    type: 'number',
                    defaultValue: 2,

                    label: 'Retention - historical events',
                    description: 'How many events should be considered for retention planning?',
                },
                {
                    setting: 'retention-whatsapp-message',
                    type: 'string',
                    defaultValue: 'Hi {name}',

                    label: 'Retention - WhatsApp message',
                    description: 'Default WhatsApp message to compose',
                },
                {
                    setting: 'schedule-day-view-start-time',
                    type: 'string',
                    defaultValue: '08:00',

                    label: 'Schedule - start time (HH:MM)',
                    description: 'Time at which the day starts on schedule',
                },
                {
                    setting: 'schedule-day-view-end-time',
                    type: 'string',
                    defaultValue: '27:30',

                    label: 'Schedule - end time (HH:MM)',
                    description:
                        'Time at which the day ends on the schedule. May continue beyond ' +
                        'midnight to finish on the next day',
                },
                {
                    setting: 'schedule-event-view-start-hours',
                    type: 'number',
                    defaultValue: 4,

                    label: 'Schedule - pre-open hours',
                    description:
                        'Number of hours before opening that volunteers are considered available ' +
                        'and shifts can be scheduled',
                },
                {
                    setting: 'schedule-event-view-end-hours',
                    type: 'number',
                    defaultValue: 4,

                    label: 'Schedule - post-close hours',
                    description:
                        'Number of hours after closing that volunteers are considered available ' +
                        'and shifts can be scheduled',
                },
                {
                    setting: 'schedule-recent-shift-count',
                    type: 'number',
                    defaultValue: 4,

                    label: 'Schedule - recent shifts',
                    description: 'Number of recent shifts to display in the context menu',
                },
                {
                    setting: 'schedule-time-step-minutes',
                    type: 'number',
                    defaultValue: 15,

                    label: 'Schedule - time step',
                    description:
                        'Time step, in minutes, defining granularity of shifts in the ' +
                        'scheduling tools',
                },
                {
                    setting: 'vendor-first-aid-email-address',
                    type: 'string',
                    defaultValue: 'crew@animecon.nl',

                    label: 'Vendor - first aid e-mail address',
                    description:
                        'E-mail address where tickets for first aid volunteers should be send to',
                },
                {
                    setting: 'vendor-first-aid-roles',
                    type: 'string',
                    defaultValue: 'First Aid',

                    label: 'Vendor - first aid roles',
                    description:
                        'Comma-separated list of roles that can be assigned to first aiders',
                },
                {
                    setting: 'vendor-security-roles',
                    type: 'string',
                    defaultValue: 'Security',

                    label: 'Vendor - security roles',
                    description:
                        'Comma-separated list of roles that can be assigned to security',
                },
            ],
        },
        'Reminder settings': {
            icon: <NotificationsActiveOutlinedIcon />,
            description:
                'Settings controlling the notification channels, scope, and automation of ' +
                'schedule reminders.',
            settings: [
                {
                    setting: 'schedule-reminders-channel-email',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Channel: e-mail',
                    description:
                        'Whether volunteers can opt in to receive upcoming schedule reminders ' +
                        'via e-mail',
                },
                {
                    setting: 'schedule-reminders-channel-sms',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Channel: RCS / SMS',
                    description:
                        'Whether volunteers can opt in to receive upcoming schedule reminders ' +
                        'via RCS / SMS',
                },
                {
                    setting: 'schedule-reminders-channel-whatsapp',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Channel: WhatsApp',
                    description:
                        'Whether volunteers can opt in to receive upcoming schedule reminders ' +
                        'via WhatsApp',
                },
                {
                    setting: 'schedule-reminders-include-favourites',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Scope: Favourited events',
                    description:
                        'Whether opted-in volunteers also receive reminders for their favourited ' +
                        'program events',
                },
                {
                    setting: 'schedule-reminders-lead-minutes',
                    type: 'number',
                    defaultValue: 30,

                    label: 'Scope: Reminder lead time',
                    description:
                        'Number of minutes before a shift or favourited event starts to send ' +
                        'the reminder',
                },
                {
                    setting: 'schedule-reminders-active-interval-minutes',
                    type: 'number',
                    defaultValue: 2,

                    label: 'Task: Active interval (minutes)',
                    description:
                        'Interval, in minutes, between reminder sweeper runs while an event is ' +
                        'active',
                },
                {
                    setting: 'schedule-reminders-idle-interval-minutes',
                    type: 'number',
                    defaultValue: 60,

                    label: 'Task: Idle interval (minutes)',
                    description:
                        'Interval, in minutes, between reminder sweeper runs when no channels ' +
                        'are enabled or no event is scheduled',
                },
                {
                    setting: 'schedule-reminders-max-sleep-interval-minutes',
                    type: 'number',
                    defaultValue: 24 * 60,

                    label: 'Task: Maximum interval (minutes)',
                    description:
                        'Maximum number of minutes the reminder sweeper may sleep while waiting ' +
                        'for a future event',
                },
            ],
        },
        'Schedule settings': {
            icon: <CalendarMonthOutlinedIcon />,
            description: 'Settings relevant to the Volunteer Portal, where folks get their shifts.',
            settings: [
                {
                    setting: 'schedule-activity-list-limit',
                    type: 'number',
                    defaultValue: 5,

                    label: 'Activity list size',
                    description:
                        'Number of active and pending activities to list for an area or location',
                },
                {
                    setting: 'schedule-check-in-rate-seconds',
                    type: 'number',
                    defaultValue: 5 * 60,

                    label: 'Client check-in rate (seconds)',
                    description:
                        'Cadence at which clients should check in for an update on the schedule',
                },
                {
                    setting: 'schedule-del-a-rie-advies',
                    type: 'boolean',
                    defaultValue: true,

                    label: 'Del a Rie Advies',
                    description: 'Whether the advice service should be enabled',
                },
                {
                    setting: 'schedule-del-a-rie-advies-genai',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Del a Rie Advies (GenAI)',
                    description:
                        'Whether Del a Rie Advies can utilize generative AI to create ' +
                        'personalised advice',
                },
                {
                    setting: 'schedule-del-a-rie-advies-time-limit',
                    type: 'number',
                    defaultValue: 5,

                    label: 'Del a Rie Advies (advice interval)',
                    description:
                        'Number of minutes that a particular piece of excellent advice should ' +
                        'be shown for',
                },
                {
                    setting: 'schedule-enable-scanner',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Enable scanner',
                    description:
                        'Whether volunteers can access the QR code scanner from the schedule ' +
                        'portal',
                },
                {
                    setting: 'schedule-logical-days',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Logical days',
                    description:
                        'Whether shifts that finish before 4am should be counted as part of ' +
                        'the previous day',
                },
                {
                    setting: 'schedule-sales-product-panel',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Sales: Product panel w/o permission',
                    description:
                        'Whether all senior volunteer should be able to see product panels ' +
                        'sales information',
                },
                {
                    setting: 'schedule-sales-sold-out',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Sales: Sold Out warnings',
                    description:
                        'Whether all volunteers should be able to see Sold Out warnings',
                },
                {
                    setting: 'schedule-search-candidate-fuzziness',
                    type: 'number',
                    defaultValue: 0.04,

                    label: 'Search result candidate (fuzziness)',
                    description: 'Fuzziness [0-1] to apply to search result matching',
                },
                {
                    setting: 'schedule-search-candidate-minimum-score',
                    type: 'number',
                    defaultValue: 0.37,

                    label: 'Search result candidate (min score)',
                    description:
                        'Minimum score [0-1] required for a candidate to be considered',
                },
                {
                    setting: 'schedule-search-result-limit',
                    type: 'number',
                    defaultValue: 5,

                    label: 'Search result limit (inline)',
                    description: 'Maximum number of inline search results that will be shown',
                },
                {
                    setting: 'schedule-show-sales-information',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Show sales information',
                    description:
                        'Whether volunteers can see ticket sales information on program event ' +
                        'pages',
                },
                {
                    setting: 'schedule-sort-past-days-last',
                    type: 'boolean',
                    defaultValue: true,

                    label: 'Sort historic days last',
                    description:
                        'Whether past days should be sorted to the bottom of the list',
                },
                {
                    setting: 'schedule-sort-past-events-last',
                    type: 'boolean',
                    defaultValue: true,

                    label: 'Sort historic events last',
                    description:
                        'Whether past events should be sorted to the bottom of the list',
                },
                {
                    setting: 'schedule-vendor-first-aid-card',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Vendor card (first aid)',
                    description: 'Inform all volunteers of on-site first aid vendors',
                },
                {
                    setting: 'schedule-vendor-security-card',
                    type: 'boolean',
                    defaultValue: false,

                    label: 'Vendor card (security)',
                    description: 'Inform all volunteers of on-site security vendors',
                },
            ],
        },
    };

    // In two steps, gather, then inject all the configured values included in the configuration.
    {
        const settings = new Set<Setting>();
        for (const category of Object.values(settingsConfiguration)) {
            for (let index = 0; index < category.settings.length; ++index)
                settings.add(category.settings[index].setting);
        }

        const settingValues = await readSettings([ ...settings ]);
        for (const category of Object.values(settingsConfiguration)) {
            for (let index = 0; index < category.settings.length; ++index) {
                category.settings[index].value =
                    settingValues[category.settings[index].setting];
            }
        }
    }

    return (
        <>
            <Section icon={ <SettingsOutlinedIcon color="primary" /> } title="Settings"
                     breadcrumbs={[
                         { label: 'System', href: '/admin/system' },
                         { label: 'Settings' },
                     ]}>
                <SectionIntroduction>
                    The Volunteer Manager behaves the way it does because we want it to, but it's
                    possible for us to change our minds. Here's the tools.
                </SectionIntroduction>
            </Section>
            { Object.entries(settingsConfiguration).map(([ t, { icon, description, settings } ]) =>
                <SettingSection key={t} icon={icon} description={description} title={t}
                                settings={settings} /> )}
            <SettingUtilitiesSection />
        </>
    );
}

export const generateMetadata = createGenerateMetadataFn('Settings', 'System');
