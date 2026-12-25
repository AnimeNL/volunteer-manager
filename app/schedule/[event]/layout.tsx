// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import './view-transitions.css';
import type { Viewport } from 'next';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { headers } from 'next/headers';

import Stack from '@mui/material/Stack';

import { AccountMenuButton } from './layout/AccountMenuButton';
import { ApplicationBar } from './layout/ApplicationBar';
import { DesktopNavigationList } from './layout/DesktopNavigationList';
import { MobileNavigationBar } from './layout/MobileNavigationBar';
import { ScheduleAutoRefresh } from './layout/ScheduleAutoRefresh';
import { ScheduleOfflineSync } from './layout/ScheduleOfflineSync';
import { ScheduleTheme } from './ScheduleTheme';
import { ScheduleToastProvider } from './components/ScheduleToastProvider';
import { SidebarEventBanner } from './layout/EventBanner';
import { computeM3ColorScheme, resolveThemeColor } from './lib/m3ColorScheme';
import { formatDate } from '@lib/Temporal';
import { getAuthenticationContext } from '@lib/auth';
import { getNavigationData } from './layout/navigationData';
import { getScheduleAccess } from './lib/access';
import { getSchedulePath } from './lib/navigationTypes';
import { getVolunteerOverviewTileStatus } from './overview/overviewTileStatus';
import { readSetting } from '@lib/Settings';

import { kCspNonceHeader } from '@lib/ContentSecurityPolicy';
import { kDefaultCheckInRateSeconds, kDefaultThemeColor, kDesktopMaxWidthPx,
    kDesktopMenuWidthPx, kSheetBorderRadiusPx } from './Constants';

/**
 * Loads event access and renders `<ApplicationBar>` alongside the user's account menu.
 */
async function ScheduleApplicationBar(props: { checkInRateSeconds: number; eventSlug: string }) {
    const scheduleContext = await getScheduleAccess(props.eventSlug);
    const user = scheduleContext?.user ?? (await getAuthenticationContext()).user;

    const { hotelBookings, hotelDismissed, ticket, ticketDismissed } = scheduleContext
        ? await getVolunteerOverviewTileStatus(scheduleContext.event, scheduleContext.user.id)
        : { hotelBookings: [], hotelDismissed: false, ticket: undefined, ticketDismissed: false };

    const hasDevelopment =
        scheduleContext?.access.can('event.settings', { event: scheduleContext.event.slug }) ??
        false;
    const hasHotelRoom = hotelBookings.length > 0;
    const hasTicket = !!ticket;
    const hasDismissedTiles = (hasHotelRoom && hotelDismissed) || (hasTicket && ticketDismissed);
    const simulatedTime = scheduleContext && scheduleContext.timeOffsetSource !== 'none'
        ? {
            href: hasDevelopment
                ? getSchedulePath(scheduleContext.event.slug, '/settings')
                : undefined,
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

    const navigationData = await getNavigationData(eventSlug);

    const nonce = requestHeaders.get(kCspNonceHeader) ?? undefined;
    const configuredCheckInRateSeconds = rawCheckInRateSeconds ?? kDefaultCheckInRateSeconds;
    const scheme = computeM3ColorScheme(themeColor);

    return (
        <ScheduleTheme nonce={nonce} scheme={scheme} themeColor={themeColor}>
            <ScheduleToastProvider>
                <NuqsAdapter>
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
                        <Stack spacing={1.5} sx={{
                            display: { xs: 'none', md: 'flex' },
                            flexShrink: 0,
                            maxHeight: 'calc(100dvh - 24px)',
                            overflowY: 'auto',
                            position: 'sticky',
                            top: 12,
                            width: kDesktopMenuWidthPx,
                        }}>
                            <SidebarEventBanner eventSlug={eventSlug} />
                            <DesktopNavigationList data={navigationData} eventSlug={eventSlug} />
                        </Stack>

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

                    <MobileNavigationBar data={navigationData} eventSlug={eventSlug} />
                </NuqsAdapter>
            </ScheduleToastProvider>
        </ScheduleTheme>
    );
}
