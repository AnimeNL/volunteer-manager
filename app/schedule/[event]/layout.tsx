// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import './view-transitions.css';
import type { Viewport } from 'next';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { headers } from 'next/headers';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';

import { AccountMenuButton } from './layout/AccountMenuButton';
import { ApplicationBar } from './layout/ApplicationBar';
import { DesktopNavigation } from './layout/DesktopNavigation';
import { EventTickets } from './events/EventTickets';
import { MobileNavigation } from './layout/MobileNavigation';
import { MuiLicense } from '@components/MuiLicense';
import { ScheduleAutoRefresh } from './layout/ScheduleAutoRefresh';
import { ScheduleOfflineSync } from './layout/ScheduleOfflineSync';
import { ScheduleTheme } from './ScheduleTheme';
import { computeM3ColorScheme, resolveThemeColor } from './lib/m3ColorScheme';
import { formatDate } from '@lib/Temporal';
import { getAuthenticationContext } from '@lib/auth';
import { getScheduleAccess } from './lib/access';
import { getVolunteerHotelBookings } from './hotel/hotelData';
import { readSetting } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';

import { kCspNonceHeader } from '@lib/ContentSecurityPolicy';
import { kDefaultCheckInRateSeconds, kDefaultThemeColor, kDesktopMaxWidthPx, kDesktopMenuWidthPx,
    kDismissibleOverviewTileSettings, kSheetBorderRadiusPx } from './Constants';

/**
 * Loads event access and renders `<ApplicationBar>` alongside the user's account menu.
 */
async function ScheduleApplicationBar(props: { checkInRateSeconds: number; eventSlug: string }) {
    const scheduleContext = await getScheduleAccess(props.eventSlug);
    const user = scheduleContext?.user ?? (await getAuthenticationContext()).user;

    const [ hotelBookings, ticket, userSettings ] = scheduleContext
        ? await Promise.all([
            getVolunteerHotelBookings(scheduleContext.event, scheduleContext.user.id),
            new EventTickets(scheduleContext.event).getVolunteerTicket(scheduleContext.user.id),
            readUserSettings(scheduleContext.user.id, [
                kDismissibleOverviewTileSettings.hotel,
                kDismissibleOverviewTileSettings.ticket,
            ], /* disableFallback= */ true),
        ])
        : [ [], undefined, undefined ];

    const hasDevelopment =
        scheduleContext?.access.can('event.settings', { event: scheduleContext.event.slug }) ??
        false;
    const hasHotelRoom = hotelBookings.length > 0;
    const hasTicket = !!ticket;
    const hasDismissedTiles =
        (hasHotelRoom && !!userSettings?.[kDismissibleOverviewTileSettings.hotel]) ||
        (hasTicket && !!userSettings?.[kDismissibleOverviewTileSettings.ticket]);
    const simulatedTime = scheduleContext && scheduleContext.timeOffsetSource !== 'none'
        ? {
            label: formatDate(scheduleContext.currentTime, 'ddd HH:mm'),
            source: scheduleContext.timeOffsetSource,
        }
        : undefined;
    const timeOffsetMs = scheduleContext?.hasTimeOffset
        ? scheduleContext.currentTime.epochMilliseconds - Date.now()
        : 0;

    return (
        <>
            { !!scheduleContext &&
                <ScheduleOfflineSync eventSlug={scheduleContext.event.slug} /> }
            <ApplicationBar
                accountMenu={
                    <AccountMenuButton avatarUrl={user?.avatarUrl}
                                       eventSlug={scheduleContext?.event.slug}
                                       hasDevelopment={hasDevelopment}
                                       hasDismissedTiles={hasDismissedTiles}
                                       hasHotelRoom={hasHotelRoom}
                                       hasTicket={hasTicket}
                                       signedIn={!!user}
                                       userName={user?.name} />
                }
                checkInRateSeconds={props.checkInRateSeconds}
                eventSlug={scheduleContext?.event.slug ?? props.eventSlug}
                hasTicket={hasTicket}
                searchEnabled={Boolean(scheduleContext)}
                simulatedTime={simulatedTime}
                timeOffsetMs={timeOffsetMs} />
        </>
    );
}

/**
 * Reads and validates the cached `theme-color` setting, falling back to `kDefaultThemeColor`.
 */
async function readValidatedThemeColor(): Promise<string> {
    return resolveThemeColor((await readSetting('theme-color')) ?? kDefaultThemeColor);
}

/**
 * Generates viewport metadata matching the schedule portal's default dark tonal shell surface so
 * installed PWAs tint the system status and navigation bars instead of falling back to the
 * manifest's static colour. Client-side overrides (Light / System) are synced by
 * `<ScheduleThemeColorSync>`.
 */
export async function generateViewport(): Promise<Viewport> {
    const themeColor = await readValidatedThemeColor();
    const scheme = computeM3ColorScheme(themeColor);

    return {
        colorScheme: 'dark light',
        themeColor: scheme.dark.shell,
    };
}

/**
 * Layout for the volunteer schedule portal. Renders a sticky desktop sidebar beside the pill
 * header dock and rounded content sheet on wide viewports, and an edge-to-edge top-rounded sheet
 * with floating bottom pill navigation on mobile.
 */
export default async function ScheduleLayout(props: LayoutProps<'/schedule/[event]'>) {
    const [
        { event: eventSlug },
        requestHeaders,
        rawCheckInRateSeconds,
        themeColor,
    ] = await Promise.all([
        props.params,
        headers(),
        readSetting('schedule-check-in-rate-seconds'),
        readValidatedThemeColor(),
    ]);

    const nonce = requestHeaders.get(kCspNonceHeader) ?? undefined;
    const configuredCheckInRateSeconds = rawCheckInRateSeconds ?? kDefaultCheckInRateSeconds;
    const scheme = computeM3ColorScheme(themeColor);

    return (
        <ScheduleTheme nonce={nonce} scheme={scheme} themeColor={themeColor}>
            <NuqsAdapter>
                <MuiLicense />
                <ScheduleAutoRefresh intervalSeconds={configuredCheckInRateSeconds} />
                <Stack direction="row" sx={{
                    flex: '1 1 auto',
                    gap: { md: 1.5 },
                    marginX: 'auto',
                    maxWidth: { md: kDesktopMaxWidthPx },
                    minHeight: { xs: 0, md: 'auto' },
                    padding: { xs: 0, md: 1.5 },
                    width: '100%',
                }}>
                    <Box sx={{
                        display: { xs: 'none', md: 'block' },
                        flexShrink: 0,
                        width: kDesktopMenuWidthPx,
                    }}>
                        <DesktopNavigation eventSlug={eventSlug} />
                    </Box>

                    <Stack direction="column" spacing={1.5} sx={{
                        flex: '1 1 auto',
                        minHeight: { xs: 0, md: 'auto' },
                        minWidth: 0,
                    }}>
                        <ScheduleApplicationBar
                            checkInRateSeconds={configuredCheckInRateSeconds}
                            eventSlug={eventSlug} />
                        <Stack component="main" spacing={1.5} useFlexGap sx={{
                            bgcolor: { xs: 'transparent', md: 'm3.sheet' },
                            borderRadius: { md: `${kSheetBorderRadiusPx}px` },
                            flex: '1 1 auto',
                            minHeight: { xs: 0, md: 'auto' },
                            minWidth: 0,
                            p: { xs: 0, md: 1.5 },
                        }}>
                            {props.children}
                        </Stack>
                    </Stack>
                </Stack>

                <Box sx={{ display: { xs: 'block', md: 'none' } }}>
                    <MobileNavigation eventSlug={eventSlug} />
                </Box>
            </NuqsAdapter>
        </ScheduleTheme>
    );
}
