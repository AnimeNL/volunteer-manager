// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { Suspense } from 'react';
import { useParams, usePathname } from 'next/navigation';

import AccessTimeIcon from '@mui/icons-material/AccessTime';
import EventNoteIcon from '@mui/icons-material/EventNote';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import HomeIcon from '@mui/icons-material/Home';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import List from '@mui/material/List';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { NavigationData, NavigationShiftStatus } from '../lib/navigationTypes';
import { ExpandableNavigationSection, NavigationLink,
    createNavigationSubItem } from './NavigationItem';
import { SecondaryNavigationItems } from './NavigationList';
import { getRelativeNavigationPath, getSchedulePath,
    isNavigationPathActive } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

/**
 * Route-aware desktop sidebar list. Renders Overview immediately in the static App Shell, and
 * accepts streamed volunteer-specific items via `children`.
 */
export function DesktopNavigationList(props: React.PropsWithChildren) {
    return (
        <List disablePadding>
            <Suspense fallback={ <OverviewItem /> }>
                <RouteAwareOverviewItem />
            </Suspense>
            {props.children}
        </List>
    );
}

/**
 * Renders volunteer-specific desktop sidebar entries streamed in behind `<Suspense>`.
 */
export function VolunteerNavigationItems(props: { data: NavigationData }) {
    const { areas, eventSlug, expandEvents, shiftStatus } = props.data;

    const pathname = usePathname();
    const relativePathname = getRelativeNavigationPath(pathname, eventSlug);

    const areaItems = areas.map(area => {
        const trailing = area.activeActivities > 0
            ? <AreaActivityBadge count={area.activeActivities} />
            : undefined;

        return createNavigationSubItem(
            eventSlug, relativePathname, `/areas/${area.id}`, area.id, area.name, trailing);
    });

    const isEventsActive = areaItems.length > 0
        ? relativePathname === '/areas'
        : isNavigationPathActive(relativePathname, '/areas');

    return (
        <>
            <NavigationLink
                href={getSchedulePath(eventSlug, '/schedule')}
                icon={ <AccessTimeIcon fontSize="small" /> }
                label="Your schedule"
                selected={isNavigationPathActive(relativePathname, '/schedule')}
                trailing={ shiftStatus ? <ShiftStatusBadge status={shiftStatus} /> : undefined } />

            <ExpandableNavigationSection
                activeIcon={ <EventNoteIcon fontSize="small" /> }
                defaultExpanded={expandEvents}
                expandLabel="areas"
                href={getSchedulePath(eventSlug, '/areas')}
                icon={ <EventNoteOutlinedIcon fontSize="small" /> }
                items={areaItems}
                label="Events"
                sectionId="events"
                selected={isEventsActive} />

            <SecondaryNavigationItems data={props.data} relativePathname={relativePathname} />
        </>
    );
}

/**
 * Renders the always-visible Overview entry. Used both as the static `<Suspense>` fallback and for
 * the live route-aware item to prevent layout shift.
 */
function OverviewItem(props: { eventSlug?: string; relativePathname?: string }) {
    const { eventSlug, relativePathname } = props;

    return (
        <NavigationLink
            activeIcon={ <HomeIcon fontSize="small" /> }
            href={eventSlug ? getSchedulePath(eventSlug) : undefined}
            icon={ <HomeOutlinedIcon fontSize="small" /> }
            label="Overview"
            selected={
                relativePathname !== undefined && isNavigationPathActive(relativePathname, '')
            } />
    );
}

/**
 * Leaf client component reading dynamic route params and pathname for the Overview item.
 */
function RouteAwareOverviewItem() {
    const params = useParams<{ event?: string }>();
    const pathname = usePathname();

    const eventSlug = typeof params.event === 'string' ? params.event : undefined;
    const relativePathname = getRelativeNavigationPath(pathname, eventSlug);

    return <OverviewItem eventSlug={eventSlug} relativePathname={relativePathname} />;
}

/**
 * Minimalist semantic status dot indicating an active (green) or upcoming (orange) shift on the
 * "Your schedule" desktop navigation item.
 */
function ShiftStatusBadge(props: { status: NavigationShiftStatus }) {
    const label = props.status === 'active'
        ? 'Active shift'
        : 'Upcoming shift within 30 minutes';

    return (
        <Tooltip title={label}>
            <ShiftStatusDot aria-label={label} role="img" status={props.status} />
        </Tooltip>
    );
}

/**
 * Bare tabular numeral displaying the number of active events in a program area.
 */
function AreaActivityBadge(props: { count: number }) {
    const label = pluralize(props.count, 'active event');

    return (
        <Tooltip title={label}>
            <Typography
                aria-label={label}
                color="inherit"
                component="span"
                role="status"
                sx={{
                    flexShrink: 0,
                    fontVariantNumeric: 'tabular-nums',
                    fontWeight: 600,
                    ml: 1,
                    opacity: 0.85,
                }}
                variant="caption">
                {props.count}
            </Typography>
        </Tooltip>
    );
}

const ShiftStatusDot = styled('span', {
    shouldForwardProp: prop => prop !== 'status',
})<{ status: NavigationShiftStatus }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        borderRadius: '50%',
        display: 'inline-block',
        flexShrink: 0,
        height: 8,
        marginLeft: theme.spacing(1),
        marginRight: theme.spacing(0.25),
        width: 8,
        variants: [
            {
                props: { status: 'active' },
                style: {
                    backgroundColor: palette.success.main,
                    boxShadow: `0 0 0 3px ${mixColor(palette.success.main, 22)}`,
                },
            },
            {
                props: { status: 'upcoming' },
                style: {
                    backgroundColor: palette.warning.main,
                    boxShadow: `0 0 0 3px ${mixColor(palette.warning.main, 22)}`,
                },
            },
        ],
    };
});
