// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import CodeIcon from '@mui/icons-material/Code';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import Divider from '@mui/material/Divider';
import FeedbackOutlinedIcon from '@mui/icons-material/FeedbackOutlined';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import IconButton from '@mui/material/IconButton';
import InstallMobileIcon from '@mui/icons-material/InstallMobile';
import LightModeIcon from '@mui/icons-material/LightMode';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import LogoutIcon from '@mui/icons-material/Logout';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness';
import Snackbar from '@mui/material/Snackbar';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useColorScheme } from '@mui/material/styles';

import { determineInitials } from '@components/Avatar';
import { getSchedulePath } from '../lib/navigationTypes';
import { useInstallPrompt } from '../lib/installPrompt';

import { kHeaderBarHeightPx } from '../Constants';

import { resetOverviewActionTiles } from '../overview/OverviewActions';
import { signOutAction } from '@lib/auth/actions';

/**
 * Props accepted by the <AccountMenuButton> component.
 */
interface AccountMenuButtonProps {
    /**
     * URL of the signed-in user's avatar image, if set.
     */
    avatarUrl?: string;

    /**
     * Slug of the active event when the signed-in user has schedule access.
     */
    eventSlug?: string;

    /**
     * Whether the signed-in volunteer has access to event settings (`event.settings`).
     */
    hasDevelopment?: boolean;

    /**
     * Whether the signed-in volunteer has dismissed at least one eligible overview tile.
     */
    hasDismissedTiles?: boolean;

    /**
     * Whether the signed-in volunteer has a confirmed hotel room booking for this event.
     */
    hasHotelRoom?: boolean;

    /**
     * Whether the signed-in volunteer has an assigned festival ticket for this event.
     */
    hasTicket?: boolean;

    /**
     * Whether the account menu is waiting for session metadata to stream in.
     */
    loading?: boolean;

    /**
     * Whether a user session is currently signed in.
     */
    signedIn?: boolean;

    /**
     * Display name of the signed-in user for alt text and initials fallback.
     */
    userName?: string;
}

/**
 * Circular M3 tonal account button and dropdown menu providing colour-scheme switching, event
 * account links, and sign-out for the schedule App Shell.
 */
export function AccountMenuButton(props: AccountMenuButtonProps) {
    const {
        avatarUrl, eventSlug, hasDevelopment, hasDismissedTiles, hasHotelRoom, hasTicket,
        loading = false, signedIn = false, userName,
    } = props;

    const { canInstall, install } = useInstallPrompt();
    const router = useRouter();

    const [ anchorEl, setAnchorEl ] = useState<HTMLElement | null>(null);
    const [ feedback, setFeedback ] = useState<string | undefined>();
    const [ resetting, setResetting ] = useState<boolean>(false);

    function handleInstall() {
        setAnchorEl(null);
        void install();
    }

    async function handleResetDashboard() {
        setAnchorEl(null);
        if (resetting)
            return;

        setResetting(true);
        try {
            const response = await resetOverviewActionTiles();
            if (response.success) {
                setFeedback('Dashboard tiles restored');
                router.refresh();
            } else {
                setFeedback(response.error ?? 'Unable to reset dashboard.');
            }
        } catch {
            setFeedback('Unable to reset dashboard.');
        } finally {
            setResetting(false);
        }
    }

    async function handleSignOut() {
        setAnchorEl(null);

        try {
            const response = await signOutAction();
            if (response.success)
                window.location.href = response.returnUrl ?? '/';
            else
                setFeedback('Unable to sign out.');
        } catch {
            setFeedback('Unable to sign out.');
        }
    }

    const initials = userName?.trim() ? determineInitials(userName) : '';

    interface EventMenuItem {
        icon: React.ReactNode;
        label: string;
        prefetch?: boolean;
        segment: string;
    }

    const personalItems: EventMenuItem[] = [];
    if (hasHotelRoom) {
        personalItems.push({
            icon: <HotelOutlinedIcon fontSize="small" />,
            label: 'Hotel room',
            prefetch: true,
            segment: '/hotel',
        });
    }
    if (hasTicket) {
        personalItems.push({
            icon: <ConfirmationNumberOutlinedIcon fontSize="small" />,
            label: 'Your ticket',
            prefetch: true,
            segment: '/ticket',
        });
    }

    const portalItems: EventMenuItem[] = [];
    if (hasDevelopment) {
        portalItems.push({
            icon: <CodeIcon fontSize="small" />,
            label: 'Development',
            segment: '/settings',
        });
    }
    portalItems.push({
        icon: <FeedbackOutlinedIcon fontSize="small" />,
        label: 'Feedback',
        segment: '/feedback',
    });

    function renderEventMenuItem(slug: string, item: EventMenuItem) {
        return (
            <MenuItem
                key={item.segment}
                component={Link}
                href={getSchedulePath(slug, item.segment)}
                onClick={() => setAnchorEl(null)}
                prefetch={item.prefetch ? true : undefined}>
                <ListItemIcon>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
            </MenuItem>
        );
    }

    const showResetDashboard = !!eventSlug && !!hasDismissedTiles;
    const showUtilitySection = canInstall || showResetDashboard;

    return (
        <>
            <IconButton aria-label="Account menu"
                        disabled={loading}
                        onClick={event => setAnchorEl(event.currentTarget)}
                        sx={{ flexShrink: 0, p: 0 }}>
                <Avatar alt={userName} src={avatarUrl} sx={{
                    bgcolor: 'secondary.main',
                    color: 'secondary.contrastText',
                    height: kHeaderBarHeightPx,
                    width: kHeaderBarHeightPx,
                }}>
                    { initials ? <Typography variant="subtitle2">{initials}</Typography> : undefined }
                </Avatar>
            </IconButton>

            <Menu anchorEl={anchorEl}
                  anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                  transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                  onClose={() => setAnchorEl(null)}
                  open={!!anchorEl}
                  slotProps={{ list: { dense: true }, paper: { sx: { minWidth: 175 } } }}>
                <ColorSchemeToggle />
                <Divider sx={{ my: 1 }} />
                { !!eventSlug && personalItems.length > 0 && (
                    <>
                        { personalItems.map(item => renderEventMenuItem(eventSlug, item)) }
                        <Divider sx={{ my: 1 }} />
                    </>
                ) }
                { showUtilitySection && (
                    <>
                        { canInstall && (
                            <MenuItem onClick={handleInstall}>
                                <ListItemIcon>
                                    <InstallMobileIcon fontSize="small" />
                                </ListItemIcon>
                                <ListItemText primary="Install app…" />
                            </MenuItem>
                        ) }
                        { showResetDashboard && (
                            <MenuItem disabled={resetting} onClick={handleResetDashboard}>
                                <ListItemIcon>
                                    <RestartAltIcon fontSize="small" />
                                </ListItemIcon>
                                <ListItemText primary="Reset dashboard" />
                            </MenuItem>
                        ) }
                        <Divider sx={{ my: 1 }} />
                    </>
                ) }
                { !!eventSlug && portalItems.map(item => renderEventMenuItem(eventSlug, item)) }
                { signedIn && (
                    <MenuItem onClick={handleSignOut}>
                        <ListItemIcon>
                            <LogoutIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primary="Sign out" />
                    </MenuItem>
                ) }
            </Menu>

            <Snackbar
                autoHideDuration={2500}
                message={feedback}
                onClose={() => setFeedback(undefined)}
                open={!!feedback} />
        </>
    );
}

/**
 * Segmented Light / System / Dark colour-scheme toggle rendered at the top of the account menu.
 */
function ColorSchemeToggle() {
    const { mode, setMode } = useColorScheme();

    function handleModeChange(_event: unknown, value: string | null) {
        if (value === 'dark' || value === 'light' || value === 'system')
            setMode(value);
    }

    return (
        <Box sx={{ px: 2, pt: 0.5 }}>
            <ToggleButtonGroup exclusive fullWidth onChange={handleModeChange} size="small"
                               value={mode ?? 'dark'}>
                <ToggleButton aria-label="Light mode" value="light">
                    <LightModeIcon fontSize="small" />
                </ToggleButton>
                <ToggleButton aria-label="System colour scheme" value="system">
                    <SettingsBrightnessIcon fontSize="small" />
                </ToggleButton>
                <ToggleButton aria-label="Dark mode" value="dark">
                    <DarkModeIcon fontSize="small" />
                </ToggleButton>
            </ToggleButtonGroup>
        </Box>
    );
}
