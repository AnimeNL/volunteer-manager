// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Setting, Settings } from '@lib/Settings';

/**
 * Helper type extracting all setting keys whose value extends `TValue`.
 */
type SettingOfType<TValue> = {
    [K in Setting]: Settings[K] extends TValue ? K : never;
}[Setting];

/**
 * Configuration for an individual configurable system setting.
 */
export type ConfigurableSetting = {
    label: string;
    description?: string;
} & (
    { setting: SettingOfType<boolean>; type: 'boolean'; defaultValue: boolean; } |
    { setting: SettingOfType<number>; type: 'number'; defaultValue: number; } |
    { setting: SettingOfType<string>; type: 'string'; defaultValue: string; }
);

/**
 * Configuration of all system settings exposed on the Settings page, grouped by section title.
 * Shared between rendering (`page.tsx`) and validation/persistence (`SettingActions.ts`).
 */
export const kSettingsConfiguration = {
    'General settings': {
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
        description: 'Settings relevant to event management across the system.',
        settings: [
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
                setting: 'program-ongoing-event-threshold-minutes',
                type: 'number',
                defaultValue: 180,

                label: 'Program - ongoing event threshold (minutes)',
                description:
                    'Duration in minutes at or above which a program timeslot is treated as an ' +
                    'ongoing event',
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
    'Schedule: Dry run': {
        description:
            'Settings controlling global dry-run mode for the Volunteer Portal and background ' +
            'reminders.',
        settings: [
            {
                setting: 'schedule-dry-run-enabled',
                type: 'boolean',
                defaultValue: false,

                label: 'Dry run mode',
                description:
                    'Enable global dry-run mode and restrict schedule notifications to ' +
                    'participating accounts',
            },
            {
                setting: 'schedule-dry-run-time-offset-seconds',
                type: 'number',
                defaultValue: 0,

                label: 'Time offset (seconds)',
                description:
                    'Number of seconds to offset the schedule clock while dry-run mode is active',
            },
        ],
    },
    'Schedule: Reminders': {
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
    'Schedule: Features': {
        description:
            'Feature toggles and configuration for optional Volunteer Portal capabilities.',
        settings: [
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
                setting: 'schedule-emergency-phone-number',
                type: 'string',
                defaultValue: '',

                label: 'Emergency phone number',
                description:
                    'Full link (e.g. tel:+440000) opened by the emergency button on the ' +
                    'schedule overview banner. Leave empty to hide the button.',
            },
            {
                setting: 'schedule-enable-calendar-subscription',
                type: 'boolean',
                defaultValue: false,

                label: 'Enable calendar subscription',
                description:
                    'Whether volunteers can subscribe to their schedule via a live ICS feed',
            },
            {
                setting: 'schedule-calendar-refresh-minutes',
                type: 'number',
                defaultValue: 15,

                label: 'Calendar refresh interval (minutes)',
                description:
                    'Suggested refresh interval advertised in subscribed ICS calendar feeds',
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
                setting: 'schedule-enable-open-shifts',
                type: 'boolean',
                defaultValue: false,

                label: 'Shift marketplace: Claiming',
                description:
                    'Whether volunteers can claim unassigned or offered-up shifts from the ' +
                    'schedule portal',
            },
            {
                setting: 'schedule-enable-shift-offers',
                type: 'boolean',
                defaultValue: false,

                label: 'Shift marketplace: Offering',
                description:
                    'Whether volunteers can offer assigned future shifts for lead approval and ' +
                    'reassignment from the schedule portal',
            },
            {
                setting: 'schedule-enable-shift-swaps',
                type: 'boolean',
                defaultValue: false,

                label: 'Shift marketplace: Swapping',
                description:
                    'Whether volunteers can swap assigned future shifts with same-team teammates ' +
                    'via shareable invite links from the schedule portal',
            },
            {
                setting: 'schedule-shift-offer-approval-cutoff-minutes',
                type: 'number',
                defaultValue: 30,

                label: 'Shift marketplace: Approval cut-off (minutes)',
                description:
                    'Minutes before a shift starts at which lead approval is always required ' +
                    'for shift offers, regardless of team settings. Set to 0 to disable.',
            },
            {
                setting: 'schedule-enable-backup-offers',
                type: 'boolean',
                defaultValue: false,

                label: 'Shift marketplace: Backup offers',
                description:
                    'Whether volunteers can assign themselves to 1-hour backup windows from ' +
                    'the open shifts page',
            },
            {
                setting: 'schedule-backup-offers-daily-limit',
                type: 'number',
                defaultValue: 2,

                label: 'Shift marketplace: Daily backup offer limit',
                description:
                    'Maximum number of backup shifts a volunteer can hold per day before ' +
                    'additional backup offers for that day are hidden. Set to 0 for no limit.',
            },
            {
                setting: 'schedule-unseen-shift-warning-hours',
                type: 'number',
                defaultValue: 24,

                label: 'Unseen shift warning threshold (hours)',
                description:
                    'Hours without opening the schedule portal before a lead is warned 30 ' +
                    'minutes ahead of a volunteer\'s shift. Set to 0 to disable.',
            },
        ],
    },
    'Schedule: Display & behaviour': {
        description:
            'Settings controlling how schedules, program lists, and sales info are presented.',
        settings: [
            {
                setting: 'schedule-active-include-hidden',
                type: 'boolean',
                defaultValue: false,

                label: 'Include hidden activities in active events',
                description:
                    'Whether hidden (non-public) program activities appear on the active ' +
                    'events page',
            },
            {
                setting: 'schedule-active-include-synthetic',
                type: 'boolean',
                defaultValue: false,

                label: 'Include synthetic activities in active events',
                description:
                    'Whether shift-synthesised internal activities appear on the active events ' +
                    'page',
            },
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
                setting: 'schedule-show-sales-information',
                type: 'boolean',
                defaultValue: false,

                label: 'Show sales information',
                description:
                    'Whether volunteers can see ticket sales information on program event ' +
                    'pages',
            },
        ],
    },
    'Schedule: Search': {
        description:
            'Tuning parameters for fuzzy search matching in the Volunteer Portal.',
        settings: [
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
        ],
    },
} as const satisfies Record<string, {
    description: string;
    settings: readonly ConfigurableSetting[];
}>;
