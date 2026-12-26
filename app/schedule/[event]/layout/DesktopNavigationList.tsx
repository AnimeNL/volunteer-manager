// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { usePathname } from 'next/navigation';

import AccessTimeIcon from '@mui/icons-material/AccessTime';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import EventNoteIcon from '@mui/icons-material/EventNote';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import HomeIcon from '@mui/icons-material/Home';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import List from '@mui/material/List';

import type { NavigationData, NavigationShiftStatus } from '../lib/navigationTypes';
import { Badge } from '../components/Badge';
import { ExpandableNavigationSection, NavigationLink,
    createNavigationSubItem } from './NavigationItem';
import { NavigationUtilityRow } from './NavigationUtilityRow';
import { SecondaryNavigationItems } from './NavigationList';
import { getRelativeNavigationPath, getSchedulePath, isExpandableNavigationPathActive,
    isNavigationPathActive, isScheduleNavigationPath,
    kEventsNavigationSegments } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';

/**
 * Route-aware desktop sidebar list rendering the quick-actions utility dock above Overview and
 * volunteer-specific navigation items.
 */
export function DesktopNavigationList(props: { data?: NavigationData; eventSlug: string }) {
    const { data, eventSlug } = props;

    const pathname = usePathname();
    const relativePathname = getRelativeNavigationPath(pathname, eventSlug);
    const hasUtilityRow = !!data && (data.hasMap || !!data.emergencyHref);

    return (
        <Box>
            { hasUtilityRow &&
                <>
                    <NavigationUtilityRow
                        emergencyHref={data.emergencyHref}
                        eventSlug={data.eventSlug}
                        hasMap={data.hasMap}
                        relativePathname={relativePathname}
                        variant="sidebar" />
                    <Divider sx={{ my: 1.25 }} />
                </> }
            <Box aria-label="Primary navigation" component="nav">
                <List disablePadding>
                    <NavigationLink
                        activeIcon={ <HomeIcon fontSize="small" /> }
                        href={getSchedulePath(eventSlug)}
                        icon={ <HomeOutlinedIcon fontSize="small" /> }
                        label="Overview"
                        selected={isNavigationPathActive(relativePathname, '')} />
                    { !!data &&
                        <VolunteerNavigationItems
                            data={data}
                            relativePathname={relativePathname} /> }
                </List>
            </Box>
        </Box>
    );
}

/**
 * Renders volunteer-specific desktop sidebar entries beneath the Overview link.
 */
function VolunteerNavigationItems(props: { data: NavigationData; relativePathname: string }) {
    const { data, relativePathname } = props;
    const { areas, eventSlug, shiftStatus } = data;

    const areaItems = areas.map(area => {
        const areaPath = `/areas/${area.id}`;
        const selected = isNavigationPathActive(relativePathname, areaPath);
        const trailing = area.activeActivities > 0
            ? <AreaActivityBadge count={area.activeActivities} selected={selected} />
            : undefined;

        return createNavigationSubItem(
            eventSlug, relativePathname, areaPath, area.id, area.name, trailing);
    });

    const isEventsActive = kEventsNavigationSegments.some(segment =>
        segment === '/areas'
            ? isExpandableNavigationPathActive(relativePathname, segment, areaItems.length > 0)
            : isNavigationPathActive(relativePathname, segment));
    const isScheduleActive = isScheduleNavigationPath(relativePathname);

    return (
        <>
            <NavigationLink
                href={getSchedulePath(eventSlug, '/schedule')}
                icon={ <AccessTimeIcon fontSize="small" /> }
                label="Your schedule"
                selected={isScheduleActive}
                trailing={
                    shiftStatus
                        ? <ShiftStatusBadge selected={isScheduleActive} status={shiftStatus} />
                        : undefined
                } />

            <ExpandableNavigationSection
                activeIcon={ <EventNoteIcon fontSize="small" /> }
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
 * Presentation attributes for each live shift status dot in desktop navigation.
 */
const kShiftStatusConfig: Record<NavigationShiftStatus, {
    animation: 'breathe' | 'none' | 'pulse';
    label: string;
    severity: 'success' | 'warning';
}> = {
    active: {
        animation: 'breathe',
        label: 'Active shift',
        severity: 'success',
    },
    imminent: {
        animation: 'pulse',
        label: 'Upcoming shift within 15 minutes',
        severity: 'warning',
    },
    upcoming: {
        animation: 'none',
        label: 'Upcoming shift within 30 minutes',
        severity: 'warning',
    },
};

/**
 * Minimalist semantic status dot indicating an active (green), imminent (pulsing orange), or
 * upcoming (static orange) shift on the "Your schedule" desktop navigation item.
 */
function ShiftStatusBadge(props: { selected: boolean; status: NavigationShiftStatus }) {
    const config = kShiftStatusConfig[props.status];

    return (
        <Box component="span" sx={{ display: 'inline-flex', flexShrink: 0, ml: 1, mr: 0.25 }}>
            <Badge
                animation={config.animation}
                aria-label={config.label}
                severity={config.severity}
                surface={props.selected ? 'secondary' : 'shell'}
                title={config.label}
                variant="dot" />
        </Box>
    );
}

/**
 * Compact tonal pill displaying the number of active events in a programme area.
 */
function AreaActivityBadge(props: { count: number; selected: boolean }) {
    const label = pluralize(props.count, 'active event');

    return (
        <Box component="span" sx={{ display: 'inline-flex', flexShrink: 0, ml: 1 }}>
            <Badge
                aria-label={label}
                count={props.count}
                severity={props.selected ? 'primary' : 'secondary'}
                surface={props.selected ? 'secondary' : 'shell'}
                title={label} />
        </Box>
    );
}
