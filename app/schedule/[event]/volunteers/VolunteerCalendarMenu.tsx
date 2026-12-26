// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useId, useState, useSyncExternalStore } from 'react';

import AddCircleIcon from '@mui/icons-material/AddCircle';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';

import { useScheduleToast } from '../components/ScheduleToastProvider';

/**
 * Props accepted by `<VolunteerCalendarMenu>`.
 */
interface VolunteerCalendarMenuProps {
    /**
     * Whether the volunteer has assigned shifts on their schedule. Defaults to `true`.
     */
    hasShifts?: boolean;

    /**
     * Base relative subscription path (`/schedule/[event]/ics?u=...&t=...`) without the
     * optional `&f=1` favourites flag.
     */
    subscriptionPath: string;
}

const kApplePlatformPattern = /iPhone|iPad|iPod|Macintosh/i;
const kNoopSubscribe = () => () => {};
const kServerApplePlatform = () => false;

/**
 * Returns whether the current browser runs on an Apple platform (iOS, iPadOS, or macOS), where
 * `webcal://` links are handled natively by Apple Calendar.
 */
function isApplePlatform(): boolean {
    return kApplePlatformPattern.test(navigator.userAgent);
}

/**
 * Hydration-safe hook reporting whether the current browser runs on an Apple platform.
 */
function useIsApplePlatform(): boolean {
    return useSyncExternalStore(kNoopSubscribe, isApplePlatform, kServerApplePlatform);
}

/**
 * Header icon button and anchored subscription menu allowing the signed-in volunteer to subscribe
 * to their live ICS schedule feed, styled to match `<VolunteerRemindersMenu>`.
 */
export function VolunteerCalendarMenu(props: VolunteerCalendarMenuProps) {
    const { hasShifts = true, subscriptionPath } = props;

    const menuId = useId();
    const applePlatform = useIsApplePlatform();
    const { showToast } = useScheduleToast();
    const [ anchorEl, setAnchorEl ] = useState<HTMLElement | null>(null);
    const [ includeFavourites, setIncludeFavourites ] = useState(true);

    const menuOpen = !!anchorEl;
    const effectiveIncludeFavourites = !hasShifts || includeFavourites;
    const resolvedPath = effectiveIncludeFavourites
        ? `${subscriptionPath}&f=1`
        : subscriptionPath;
    const primaryActionLabel = applePlatform ? 'Open in Apple Calendar' : 'Add to Google Calendar';

    function handleOpenMenu(event: React.MouseEvent<HTMLElement>) {
        setAnchorEl(event.currentTarget);
    }

    function handleCloseMenu() {
        setAnchorEl(null);
    }

    function handleOpenCalendarApp() {
        setAnchorEl(null);

        const webcalUrl = `webcal://${window.location.host}${resolvedPath}`;
        if (applePlatform) {
            window.location.href = webcalUrl;
            return;
        }

        const googleCalendarUrl =
            `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`;
        window.open(googleCalendarUrl, '_blank', 'noopener,noreferrer');
    }

    async function handleCopyUrl() {
        setAnchorEl(null);
        const url = `${window.location.origin}${resolvedPath}`;
        try {
            await navigator.clipboard.writeText(url);
            showToast({
                durationMs: 4000,
                key: 'volunteer-calendar',
                message: 'Subscription link copied',
                tone: 'success',
            });
        } catch {
            showToast({
                durationMs: 4000,
                key: 'volunteer-calendar',
                message: 'Unable to copy subscription link',
                tone: 'error',
            });
        }
    }

    const scopeLabel = !hasShifts
        ? 'favourited events'
        : (effectiveIncludeFavourites ? 'shifts and favourited events' : 'assigned shifts');

    return (
        <>
            <Tooltip title="Subscribe to calendar">
                <IconButton
                    aria-controls={menuOpen ? menuId : undefined}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    aria-label="Subscribe to calendar"
                    onClick={handleOpenMenu}>
                    <Badge
                        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                        badgeContent={
                            <AddCircleIcon
                                sx={{
                                    bgcolor: { xs: 'background.default', md: 'm3.sheet' },
                                    borderRadius: '50%',
                                    fontSize: '0.85rem',
                                }} />
                        }
                        overlap="circular">
                        <CalendarMonthOutlinedIcon />
                    </Badge>
                </IconButton>
            </Tooltip>

            <Menu
                anchorEl={anchorEl}
                anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                id={menuId}
                onClose={handleCloseMenu}
                open={menuOpen}
                slotProps={{ list: { dense: true }, paper: { sx: { width: 280 } } }}
                transformOrigin={{ horizontal: 'right', vertical: 'top' }}>
                <Box sx={{ px: 1.5, pt: 0.5, pb: 1 }}>
                    <Typography color="primary" component="div" variant="subtitle2">
                        Calendar
                    </Typography>
                    <Typography color="textSecondary" component="div" variant="caption">
                        Includes {scopeLabel}.
                    </Typography>
                </Box>

                <Divider sx={{ mb: 0.5 }} />

                <MenuItem onClick={handleOpenCalendarApp}>
                    <ListItemIcon>
                        <OpenInNewOutlinedIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText primary={primaryActionLabel} />
                </MenuItem>

                <MenuItem onClick={() => void handleCopyUrl()}>
                    <ListItemIcon>
                        <ContentCopyOutlinedIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText primary="Copy subscription URL" />
                </MenuItem>

                { hasShifts &&
                    <>
                        <Divider sx={{ my: 0.5 }} />

                        <MenuItem
                            onClick={() => setIncludeFavourites(current => !current)}
                            selected={includeFavourites}>
                            <ListItemIcon>
                                <StarBorderOutlinedIcon fontSize="small" />
                            </ListItemIcon>
                            <ListItemText primary="Include favourites" />
                            { includeFavourites &&
                                <CheckIcon color="inherit" fontSize="small" sx={{ ml: 1.5 }} /> }
                        </MenuItem>
                    </> }

                <Divider sx={{ my: 0.5 }} />

                <Box sx={{ px: 1.5, py: 0.5 }}>
                    <Typography color="textSecondary" component="div" variant="caption">
                        Calendar apps can take up to 24 hours to refresh. Check the portal for
                        last-minute changes.
                    </Typography>
                </Box>
            </Menu>
        </>
    );
}
