// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';

import type { SchedulerEvent, SchedulerEventColor, SchedulerResource }
    from '@mui/x-scheduler-premium/models';
import Card from '@mui/material/Card';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { VendorScheduleDay } from '../vendorScheduleDays';
import type { VendorScheduleMember, VendorScheduleShift } from '../VendorSchedule';
import { MuiLicense } from '@components/MuiLicense';

/**
 * Height of the scheduler's built-in day header row, hidden when the day-navigation bar is shown.
 */
const kVendorCalendarHeaderHeightPx = 89;

/**
 * Full 24-hour natural height without the day header (24 * 46px hour rows plus all-day row/buffer)
 * so the vendor schedule grid renders without an internal scrollbar.
 */
const kVendorCalendarHeightPx = 1136;

/**
 * Lazily loads the MUI X Scheduler Premium day view so non-scheduler routes avoid its bundle.
 */
const StandaloneCompactDayViewPremium = dynamic(
    () => import('@mui/x-scheduler-premium/compact-day-view-premium')
        .then(module => module.StandaloneCompactDayViewPremium),
    { ssr: false });

/**
 * Distinct MUI scheduler colour palettes cycled across vendor resources.
 */
const kResourceColors: readonly SchedulerEventColor[] = [
    'blue', 'teal', 'purple', 'orange', 'green', 'indigo', 'pink', 'amber', 'red', 'lime',
];

/**
 * Props accepted by the <VendorScheduleCalendar> component.
 */
interface VendorScheduleCalendarProps {
    /**
     * Ordered calendar days available for navigation.
     */
    days: VendorScheduleDay[];

    /**
     * Zero-based index into `days` selected on initial render.
     */
    initialDayIndex: number;

    /**
     * Chronologically sorted vendor shifts to display on the calendar.
     */
    shifts: VendorScheduleShift[];

    /**
     * Whether to display the wall-clock current time indicator line on the calendar.
     */
    showCurrentTimeIndicator?: boolean;

    /**
     * IANA timezone of the event in which shift times should be rendered.
     */
    timeZone: string;

    /**
     * Alphabetically sorted vendors participating in this schedule.
     */
    vendors: VendorScheduleMember[];
}

/**
 * Full-size, read-only single-day calendar displaying all scheduled shifts for a vendor team,
 * defaulting to the current day with previous/next day navigation across the event window.
 */
export function VendorScheduleCalendar(props: VendorScheduleCalendarProps) {
    const {
        days, initialDayIndex, shifts, showCurrentTimeIndicator = true, timeZone, vendors,
    } = props;

    const [ selectedDayIndex, setSelectedDayIndex ] = useState(initialDayIndex);
    const activeDayIndex = Math.min(Math.max(selectedDayIndex, 0), Math.max(days.length - 1, 0));
    const activeDay = days[activeDayIndex];

    const vendorNames = new Map<number, string>();
    const resources: SchedulerResource[] = vendors.map((vendor, index) => {
        vendorNames.set(vendor.id, vendor.name);
        return {
            eventColor: kResourceColors[index % kResourceColors.length],
            id: `${vendor.id}`,
            title: vendor.name,
        };
    });

    const events: SchedulerEvent[] = shifts.map(shift => ({
        end: shift.end,
        id: shift.id,
        resource: `${shift.vendorId}`,
        start: shift.start,
        title: vendorNames.get(shift.vendorId) ?? '',
    }));

    const visibleDate = new Date(activeDay.date);
    const hideCalendarHeader = days.length > 1;

    return (
        <>
            <MuiLicense />
            { hideCalendarHeader &&
                <Card sx={{ px: 0.75, py: 0.5 }}>
                    <Stack direction="row" sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}>
                        <IconButton aria-label="Previous day"
                                    disabled={activeDayIndex <= 0}
                                    onClick={() => setSelectedDayIndex(i => Math.max(0, i - 1))}
                                    size="small">
                            <ChevronLeftIcon />
                        </IconButton>
                        <Typography component="div" variant="subtitle2">
                            {activeDay.label}
                        </Typography>
                        <IconButton aria-label="Next day"
                                    disabled={activeDayIndex >= days.length - 1}
                                    onClick={() => setSelectedDayIndex(
                                        i => Math.min(days.length - 1, i + 1))}
                                    size="small">
                            <ChevronRightIcon />
                        </IconButton>
                    </Stack>
                </Card> }
            <Card sx={{
                height: hideCalendarHeader
                    ? kVendorCalendarHeightPx
                    : kVendorCalendarHeightPx + kVendorCalendarHeaderHeightPx,
            }}>
                <StandaloneCompactDayViewPremium
                    dateLocale="en-GB"
                    displayTimezone={timeZone}
                    events={events}
                    readOnly
                    resources={resources}
                    showCurrentTimeIndicator={showCurrentTimeIndicator}
                    sx={hideCalendarHeader
                        ? { border: 'none', '& > [aria-rowindex="1"]': { display: 'none' } }
                        : { border: 'none' }}
                    visibleDate={visibleDate} />
            </Card>
        </>
    );
}
