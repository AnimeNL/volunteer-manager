// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useId, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';

import AccessTimeIcon from '@mui/icons-material/AccessTime';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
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
import MapIcon from '@mui/icons-material/Map';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { NavigationData, NavigationShiftStatus } from '../lib/navigationTypes';
import { Badge } from '../components/Badge';
import { EmergencyContactDialog } from '../components/EventBannerChrome';
import { ExpandChevron } from '../components/ScheduleRowPrimitives';
import { NavigationLink, NavigationPill, SecondaryNavigationItems,
    kShiftStatusStyles } from './NavigationItem';
import { getRelativeNavigationPath, getSchedulePath, isExpandableNavigationPathActive,
    isNavigationPathActive, isScheduleNavigationPath,
    kEventsNavigationSegments } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

import { kPillBorderRadius } from '../Constants';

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
 * Route-aware desktop sidebar list rendering primary and volunteer-specific navigation items, with
 * an optional emergency “Need help?” pill at the bottom of the menu list.
 */
export function DesktopNavigationList(props: { data?: NavigationData; eventSlug: string }) {
    const { data, eventSlug } = props;
    const relativePathname = getRelativeNavigationPath(usePathname(), eventSlug);
    const [ helpOpen, setHelpOpen ] = useState<boolean>(false);
    const emergencyHref = data?.emergencyHref;

    return (
        <Box>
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
            { !!emergencyHref &&
                <>
                    <Divider sx={{ my: 1.25 }} />
                    <HelpFooterButton
                        aria-expanded={helpOpen}
                        aria-haspopup="dialog"
                        aria-label="Need help? Emergency contact"
                        onClick={() => setHelpOpen(true)}
                        type="button">
                        <PhoneInTalkIcon fontSize="small" />
                        <Typography component="span" noWrap sx={{ fontWeight: 600 }} variant="body2">
                            Need help?
                        </Typography>
                    </HelpFooterButton>
                    <EmergencyContactDialog
                        emergencyHref={emergencyHref}
                        onClose={() => setHelpOpen(false)}
                        open={helpOpen} />
                </> }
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
                            borderLeft: 2,
                            borderLeftColor: 'm3.treeLine',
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

            { data.hasMap &&
                <NavigationLink
                    activeIcon={ <MapIcon fontSize="small" /> }
                    href={getSchedulePath(eventSlug, '/map')}
                    icon={ <MapOutlinedIcon fontSize="small" /> }
                    label="Festival map"
                    selected={isNavigationPathActive(relativePathname, '/map')} /> }

            <SecondaryNavigationItems data={data} relativePathname={relativePathname} />
        </>
    );
}

const HelpFooterButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const errorColor = palette.error.main;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(errorColor, 11, palette.background.default),
        borderRadius: kPillBorderRadius,
        color: errorColor,
        display: 'flex',
        gap: theme.spacing(2),
        justifyContent: 'flex-start',
        minHeight: 38,
        paddingBlock: theme.spacing(0.5),
        paddingInline: theme.spacing(2),
        transition: theme.transitions.create([ 'background-color', 'transform' ], {
            duration: theme.transitions.duration.shortest,
        }),
        width: '100%',
        '&:hover': { backgroundColor: mixColor(errorColor, 19, palette.background.default) },
        '&:focus-visible': { outline: `2px solid ${errorColor}`, outlineOffset: 2 },
        '&:active': { transform: 'scale(0.98)' },
        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
            '&:active': { transform: 'none' },
        },
        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(errorColor, 15, palette.background.default),
            '&:hover': { backgroundColor: mixColor(errorColor, 23, palette.background.default) },
        }),
    };
});
