// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { usePathname } from 'next/navigation';

import AccessTimeIcon from '@mui/icons-material/AccessTime';
import Box from '@mui/material/Box';
import EventNoteIcon from '@mui/icons-material/EventNote';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import HomeIcon from '@mui/icons-material/Home';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import List from '@mui/material/List';

import type { NavigationData, NavigationShiftStatus } from '../lib/navigationTypes';
import { Badge } from '../components/Badge';
import { ExpandableNavigationSection, NavigationLink,
    createNavigationSubItem } from './NavigationItem';
import { SecondaryNavigationItems } from './NavigationList';
import { getRelativeNavigationPath, getSchedulePath, isExpandableNavigationPathActive,
    isNavigationPathActive } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';

/**
 * Route-aware desktop sidebar list rendering Overview above volunteer-specific navigation items.
 */
export function DesktopNavigationList(props: { data?: NavigationData; eventSlug: string }) {
    const { data, eventSlug } = props;

    const pathname = usePathname();
    const relativePathname = getRelativeNavigationPath(pathname, eventSlug);

    return (
        <List disablePadding>
            <NavigationLink
                activeIcon={ <HomeIcon fontSize="small" /> }
                href={getSchedulePath(eventSlug)}
                icon={ <HomeOutlinedIcon fontSize="small" /> }
                label="Overview"
                selected={isNavigationPathActive(relativePathname, '')} />
            { !!data &&
                <VolunteerNavigationItems data={data} relativePathname={relativePathname} /> }
        </List>
    );
}

/**
 * Renders volunteer-specific desktop sidebar entries beneath the Overview link.
 */
function VolunteerNavigationItems(props: { data: NavigationData; relativePathname: string }) {
    const { data, relativePathname } = props;
    const { areas, eventSlug, expandEvents, shiftStatus } = data;

    const areaItems = areas.map(area => {
        const trailing = area.activeActivities > 0
            ? <AreaActivityBadge count={area.activeActivities} />
            : undefined;

        return createNavigationSubItem(
            eventSlug, relativePathname, `/areas/${area.id}`, area.id, area.name, trailing);
    });

    const isEventsActive = isExpandableNavigationPathActive(
        relativePathname, '/areas', areaItems.length > 0) ||
        isNavigationPathActive(relativePathname, '/events') ||
        isNavigationPathActive(relativePathname, '/locations');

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

            <SecondaryNavigationItems data={data} relativePathname={relativePathname} />
        </>
    );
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
        <Box component="span" sx={{ display: 'inline-flex', flexShrink: 0, ml: 1, mr: 0.25 }}>
            <Badge
                animation={props.status === 'active' ? 'breathe' : 'none'}
                aria-label={label}
                severity={props.status === 'active' ? 'success' : 'warning'}
                title={label}
                variant="dot" />
        </Box>
    );
}

/**
 * Compact tonal pill displaying the number of active events in a program area.
 */
function AreaActivityBadge(props: { count: number }) {
    const label = pluralize(props.count, 'active event');

    return (
        <Box component="span" sx={{ display: 'inline-flex', flexShrink: 0, ml: 1 }}>
            <Badge
                aria-label={label}
                count={props.count}
                severity="secondary"
                surface="shell"
                title={label} />
        </Box>
    );
}
