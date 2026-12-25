// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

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
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { useColorScheme } from '@mui/material/styles';

import { Avatar } from '@components/Avatar';
import { SearchClientCache } from '../search/SearchClientCache';
import { clearOfflineScheduleCache } from './ScheduleOfflineSync';
import { getSchedulePath } from '../lib/navigationTypes';
import { useInstallPrompt } from '../lib/installPrompt';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { kHeaderBarHeightPx } from '../Constants';

import { resetOverviewActionTiles } from '../overview/OverviewActions';
import { signOutAction } from '@lib/auth/actions';

/**
 * Event-scoped link rendered inside the account dropdown menu.
 */
interface EventMenuItem {
    icon: React.ReactNode;
    label: string;
    segment: string;
}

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
        signedIn = false, userName,
    } = props;

    const { canInstall, install } = useInstallPrompt();
    const { showToast } = useScheduleToast();
    const router = useRouter();

    const [ anchorEl, setAnchorEl ] = useState<HTMLElement | null>(null);
    const [ isPending, startTransition ] = useTransition();

    function handleInstall() {
        setAnchorEl(null);
        void install();
    }

    function handleResetDashboard() {
        setAnchorEl(null);
        if (isPending)
            return;

        startTransition(async () => {
            try {
                const response = await resetOverviewActionTiles();
                if (response.success) {
                    showToast({
                        durationMs: 2500,
                        key: 'account-feedback',
                        message: 'Dashboard tiles restored',
                        tone: 'success',
                    });
                    router.refresh();
                } else {
                    showToast({
                        durationMs: 2500,
                        key: 'account-feedback',
                        message: response.error ?? 'Unable to reset dashboard.',
                        tone: 'error',
                    });
                }
            } catch {
                showToast({
                    durationMs: 2500,
                    key: 'account-feedback',
                    message: 'Unable to reset dashboard.',
                    tone: 'error',
                });
            }
        });
    }

    function handleSignOut() {
        setAnchorEl(null);
        if (isPending)
            return;

        startTransition(async () => {
            let response;
            try {
                response = await signOutAction();
            } catch {
                showToast({
                    durationMs: 2500,
                    key: 'account-feedback',
                    message: 'Unable to sign out.',
                    tone: 'error',
                });
                return;
            }

            if (response.success) {
                SearchClientCache.getInstance().clear();
                try {
                    await clearOfflineScheduleCache();
                } catch {
                    // Ignore offline cache cleanup failures during sign-out.
                }
                window.location.href = response.returnUrl ?? '/';
            } else {
                showToast({
                    durationMs: 2500,
                    key: 'account-feedback',
                    message: 'Unable to sign out.',
                    tone: 'error',
                });
            }
        });
    }

    const personalItems: EventMenuItem[] = [];
    if (hasHotelRoom) {
        personalItems.push({
            icon: <HotelOutlinedIcon fontSize="small" />,
            label: 'Hotel room',
            segment: '/hotel',
        });
    }
    if (hasTicket) {
        personalItems.push({
            icon: <ConfirmationNumberOutlinedIcon fontSize="small" />,
            label: 'Your ticket',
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
                onClick={() => setAnchorEl(null)}>
                <ListItemIcon>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
            </MenuItem>
        );
    }

    const showResetDashboard = !!eventSlug && !!hasDismissedTiles;
    const showUtilitySection = canInstall || showResetDashboard;

    return (
        <>
            <IconButton aria-expanded={Boolean(anchorEl)}
                        aria-haspopup="menu"
                        aria-label="Account menu"
                        onClick={event => setAnchorEl(event.currentTarget)}
                        sx={{ flexShrink: 0, p: 0 }}>
                <Avatar src={avatarUrl} sx={{
                    fontSize: '0.875rem',
                    fontWeight: 500,
                    height: kHeaderBarHeightPx,
                    width: kHeaderBarHeightPx,
                }}>
                    {userName}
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
                { !!eventSlug && personalItems.map(item => renderEventMenuItem(eventSlug, item)) }
                { !!eventSlug && personalItems.length > 0 && <Divider sx={{ my: 1 }} /> }
                { canInstall && (
                    <MenuItem onClick={handleInstall}>
                        <ListItemIcon>
                            <InstallMobileIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primary="Install app…" />
                    </MenuItem>
                ) }
                { showResetDashboard && (
                    <MenuItem disabled={isPending} onClick={handleResetDashboard}>
                        <ListItemIcon>
                            <RestartAltIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primary="Reset dashboard" />
                    </MenuItem>
                ) }
                { showUtilitySection && <Divider sx={{ my: 1 }} /> }
                { !!eventSlug && portalItems.map(item => renderEventMenuItem(eventSlug, item)) }
                { signedIn && (
                    <MenuItem disabled={isPending} onClick={handleSignOut}>
                        <ListItemIcon>
                            <LogoutIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primary="Sign out" />
                    </MenuItem>
                ) }
            </Menu>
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
