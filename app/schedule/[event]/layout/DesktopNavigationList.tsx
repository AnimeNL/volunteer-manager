// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useId, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';

import AccessTimeIcon from '@mui/icons-material/AccessTime';
import Box from '@mui/material/Box';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import EventNoteIcon from '@mui/icons-material/EventNote';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import HomeIcon from '@mui/icons-material/Home';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';

import type { NavigationData, NavigationShiftStatus } from '../lib/navigationTypes';
import { Badge } from '../components/Badge';
import { ExpandChevron } from '../components/ScheduleRowPrimitives';
import { NavigationLink, NavigationPill, SecondaryNavigationItems,
    kShiftStatusStyles } from './NavigationItem';
import { NavigationUtilityRow } from './NavigationUtilityRow';
import { getRelativeNavigationPath, getSchedulePath, isExpandableNavigationPathActive,
    isNavigationPathActive, isScheduleNavigationPath,
    kEventsNavigationSegments } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';

const kEventsExpandedStorageKey = 'schedule-nav-expand-events';
const kEventsExpandedListeners = new Set<() => void>();

function subscribeEventsExpanded(callback: () => void): () => void {
    kEventsExpandedListeners.add(callback);
    const handleStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === kEventsExpandedStorageKey)
            callback();
    };
    window.addEventListener('storage', handleStorage);
    return () => {
        kEventsExpandedListeners.delete(callback);
        window.removeEventListener('storage', handleStorage);
    };
}

function readEventsExpanded(): boolean {
    try {
        return window.localStorage.getItem(kEventsExpandedStorageKey) !== 'false';
    } catch {
        return true;
    }
}

function toggleEventsExpanded(next: boolean): void {
    try {
        window.localStorage.setItem(kEventsExpandedStorageKey, String(next));
    } catch {
        // Ignore storage errors in restricted browsing contexts.
    }
    for (const listener of kEventsExpandedListeners)
        listener();
}

const kDesktopShiftLabels: Record<NavigationShiftStatus, string> = {
    active: 'Active shift',
    imminent: 'Upcoming shift within 15 minutes',
    upcoming: 'Upcoming shift within 30 minutes',
};

/**
 * Route-aware desktop sidebar list rendering the quick-actions utility dock above Overview and
 * volunteer-specific navigation items.
 */
export function DesktopNavigationList(props: { data?: NavigationData; eventSlug: string }) {
    const { data, eventSlug } = props;
    const relativePathname = getRelativeNavigationPath(usePathname(), eventSlug);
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

function VolunteerNavigationItems(props: { data: NavigationData; relativePathname: string }) {
    const { data, relativePathname } = props;
    const { areas, eventSlug, shiftStatus } = data;
    const collapseId = useId();
    const expanded = useSyncExternalStore(subscribeEventsExpanded, readEventsExpanded, () => true);

    const isEventsActive = kEventsNavigationSegments.some(segment =>
        segment === '/areas'
            ? isExpandableNavigationPathActive(relativePathname, segment, areas.length > 0)
            : isNavigationPathActive(relativePathname, segment));
    const isScheduleActive = isScheduleNavigationPath(relativePathname);
    const eventsHref = getSchedulePath(eventSlug, '/areas');

    const shiftBadge = shiftStatus ? (() => {
        const style = kShiftStatusStyles[shiftStatus];
        const label = kDesktopShiftLabels[shiftStatus];
        return (
            <Box component="span" sx={{ display: 'inline-flex', flexShrink: 0, ml: 1, mr: 0.25 }}>
                <Badge animation={style.animation} aria-label={label} severity={style.severity}
                       surface={isScheduleActive ? 'secondary' : 'shell'} title={label}
                       variant="dot" />
            </Box>
        );
    })() : undefined;

    return (
        <>
            <NavigationLink
                href={getSchedulePath(eventSlug, '/schedule')}
                icon={ <AccessTimeIcon fontSize="small" /> }
                label="Your schedule"
                selected={isScheduleActive}
                trailing={shiftBadge} />

            { !areas.length &&
                <NavigationLink
                    activeIcon={ <EventNoteIcon fontSize="small" /> }
                    href={eventsHref}
                    icon={ <EventNoteOutlinedIcon fontSize="small" /> }
                    label="Events"
                    selected={isEventsActive} /> }

            { areas.length > 0 &&
                <>
                    <ListItem
                        disablePadding
                        sx={{ mb: 0.25 }}
                        secondaryAction={
                            <IconButton
                                aria-controls={expanded ? collapseId : undefined}
                                aria-expanded={expanded}
                                aria-label={`${expanded ? 'Collapse' : 'Expand'} areas`}
                                edge="end"
                                onClick={() => toggleEventsExpanded(!expanded)}
                                size="small"
                                sx={{
                                    color: isEventsActive ? 'secondary.contrastText' : 'inherit',
                                    ml: 0.5,
                                    mr: -0.5,
                                    opacity: 0.7,
                                    p: 0.25,
                                }}>
                                <ExpandChevron expanded={expanded} sx={{ color: 'inherit' }} />
                            </IconButton>
                        }>
                        <NavigationLink
                            activeIcon={ <EventNoteIcon fontSize="small" /> }
                            hasAction
                            href={eventsHref}
                            icon={ <EventNoteOutlinedIcon fontSize="small" /> }
                            label="Events"
                            selected={isEventsActive} />
                    </ListItem>

                    <Collapse id={collapseId} in={expanded} unmountOnExit>
                        <List disablePadding sx={{
                            borderColor: 'm3.treeLine',
                            borderLeft: 2,
                            mb: 0.5,
                            ml: 3.125,
                            pl: 1.125,
                        }}>
                            { areas.map(area => {
                                const areaPath = `/areas/${area.id}`;
                                const selected = isNavigationPathActive(relativePathname, areaPath);
                                const label = pluralize(area.activeActivities, 'active event');

                                return (
                                    <NavigationPill
                                        key={area.id}
                                        component={Link}
                                        href={getSchedulePath(eventSlug, areaPath)}
                                        nested
                                        selected={selected}>
                                        <ListItemText
                                            primary={area.name}
                                            slotProps={{
                                                primary: { noWrap: true, variant: 'body2' },
                                            }} />
                                        { area.activeActivities > 0 &&
                                            <Box component="span" sx={{
                                                display: 'inline-flex',
                                                flexShrink: 0,
                                                ml: 1,
                                            }}>
                                                <Badge
                                                    aria-label={label}
                                                    count={area.activeActivities}
                                                    severity={selected ? 'primary' : 'secondary'}
                                                    surface={selected ? 'secondary' : 'shell'}
                                                    title={label} />
                                            </Box> }
                                    </NavigationPill>
                                );
                            }) }
                        </List>
                    </Collapse>
                </> }

            <SecondaryNavigationItems data={data} relativePathname={relativePathname} />
        </>
    );
}
