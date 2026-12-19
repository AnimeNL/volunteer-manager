// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { usePathname } from 'next/navigation';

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
import { getRelativeNavigationPath, getSchedulePath, isExpandableNavigationPathActive,
    isNavigationPathActive } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';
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
            <AreaActivityCount
                aria-label={label}
                color="inherit"
                component="span"
                role="status"
                variant="caption">
                {props.count}
            </AreaActivityCount>
        </Tooltip>
    );
}

const AreaActivityCount = styled(Typography)(({ theme }) => ({
    flexShrink: 0,
    fontVariantNumeric: 'tabular-nums',
    fontWeight: 600,
    marginLeft: theme.spacing(1),
    opacity: 0.85,
})) as typeof Typography;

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
