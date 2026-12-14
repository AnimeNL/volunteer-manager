// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { cache } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';

import { BannerActions, BannerHeading, BannerScrim, BannerSubtitle } from '../components/EventBannerChrome';
import { formatDate } from '@lib/Temporal';
import { getEvent } from '@lib/cache';
import { getSchedulePath } from '../lib/navigationTypes';
import { readSetting } from '@lib/Settings';

import { kSheetBorderRadiusPx } from '../Constants';

/**
 * Props accepted by the <SidebarEventBanner> and <MobileEventBanner> components.
 */
interface EventBannerProps {
    /**
     * Slug of the active `[event]` segment.
     */
    eventSlug: string;
}

/**
 * Visual configuration for each event banner surface variant.
 */
const kBannerVariants = {
    mobile: {
        headingVariant: 'h6' as const,
        px: 2,
        py: 1.5,
        subtitleVariant: 'body2' as const,
        surface: 'sheet' as const,
    },
    sidebar: {
        headingVariant: 'subtitle2' as const,
        px: 1.5,
        py: 1.25,
        subtitleVariant: 'caption' as const,
        surface: 'dark' as const,
    },
};

/**
 * Formats an event's start and end dates into a compact range in the event's local timezone
 * (e.g. "Jun 12–14", "May 30–Jun 1", or "Jun 12").
 */
function formatEventDateRange(
    startTime: Temporal.ZonedDateTime,
    endTime: Temporal.ZonedDateTime,
    timeZone: string,
): string {
    const start = startTime.withTimeZone(timeZone);
    const end = endTime.withTimeZone(timeZone);

    if (start.year === end.year && start.month === end.month) {
        if (start.day === end.day)
            return formatDate(start, 'MMM D');

        return `${formatDate(start, 'MMM D')}–${end.day}`;
    }

    return `${formatDate(start, 'MMM D')}–${formatDate(end, 'MMM D')}`;
}

/**
 * Resolves the banner image URL, title, and date/venue subtitle for the `[event]` segment.
 */
const loadEventBanner = cache(async (eventSlug: string) => {
    const event = await getEvent(eventSlug);
    const imageUrl = event?.imageUrl ?? '/images/admin/event-header.jpg';
    const title = event?.shortName || event?.name || 'AnimeCon';

    const subtitleParts: string[] = [];
    if (event) {
        subtitleParts.push(formatEventDateRange(event.startTime, event.endTime, event.timeZone));

        const venue = event.location?.replace(/,.*$/, '').trim();
        if (venue)
            subtitleParts.push(venue);
    }

    return {
        hasMap: Boolean(event?.mapUrl),
        imageUrl,
        subtitle: subtitleParts.join(' · '),
        title,
    };
});

/**
 * Renders event banner metadata for either the sidebar or mobile overview.
 */
async function EventBannerContent(
    props: EventBannerProps & { variant: keyof typeof kBannerVariants })
{
    const { imageUrl, subtitle, title } = await loadEventBanner(props.eventSlug);
    const config = kBannerVariants[props.variant];

    return (
        <>
            <Box component="img" alt={title} src={imageUrl}
                 sx={{ display: 'block', height: '100%', objectFit: 'cover', width: '100%' }} />
            <BannerScrim aria-hidden="true" surface={config.surface} />
            <Stack spacing={0.25} sx={{
                bottom: 0,
                left: 0,
                pointerEvents: 'none',
                position: 'absolute',
                px: config.px,
                py: config.py,
                right: 0,
            }}>
                <BannerHeading noWrap surface={config.surface} variant={config.headingVariant}>
                    {title}
                </BannerHeading>
                { !!subtitle &&
                    <BannerSubtitle noWrap surface={config.surface}
                                    variant={config.subtitleVariant}>
                        {subtitle}
                    </BannerSubtitle> }
            </Stack>
        </>
    );
}

/**
 * Fixed-height sidebar event banner for the desktop navigation rail.
 */
export function SidebarEventBanner(props: EventBannerProps) {
    return (
        <Card sx={{ height: 112, position: 'relative' }}>
            <EventBannerContent eventSlug={props.eventSlug} variant="sidebar" />
        </Card>
    );
}

/**
 * Mobile-only widescreen event banner rendered flush at the top of the overview sheet.
 */
export async function MobileEventBanner(props: EventBannerProps) {
    const [ banner, emergencySetting ] = await Promise.all([
        loadEventBanner(props.eventSlug),
        readSetting('schedule-emergency-phone-number'),
    ]);

    const emergencyHref = emergencySetting?.trim() || undefined;
    const mapHref = banner.hasMap ? getSchedulePath(props.eventSlug, '/map') : undefined;

    return (
        <Card sx={{
            aspectRatio: '22 / 9',
            borderRadius: `${kSheetBorderRadiusPx}px ${kSheetBorderRadiusPx}px 0 0`,
            display: { xs: 'block', md: 'none' },
            flexShrink: 0,
            position: 'relative',
        }}>
            <EventBannerContent eventSlug={props.eventSlug} variant="mobile" />
            { (!!emergencyHref || !!mapHref) &&
                <BannerActions emergencyHref={emergencyHref} mapHref={mapHref} /> }
        </Card>
    );
}
