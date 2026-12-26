// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useState, useTransition } from 'react';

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
import { useColorScheme } from '@mui/material/styles';

import { Avatar } from '@components/Avatar';
import { SearchClientCache } from '../search/SearchClientCache';
import { SegmentedControl } from '../components/SegmentedControl';
import { clearOfflineScheduleCache } from './ScheduleOfflineSync';
import { getSchedulePath } from '../lib/navigationTypes';
import { useInstallPrompt } from '../lib/installPrompt';
import { useScheduleAction } from '../lib/useScheduleAction';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { kHeaderBarHeightPx } from '../Constants';

import { resetOverviewActionTiles } from '../overview/OverviewActions';
import { signOutAction } from '@lib/auth/actions';

interface EventMenuItem {
    icon: React.ReactNode;
    label: string;
    segment: string;
}

interface AccountMenuButtonProps {
    avatarUrl?: string;
    eventSlug?: string;
    hasDevelopment?: boolean;
    hasDismissedTiles?: boolean;
    hasHotelRoom?: boolean;
    hasTicket?: boolean;
    signedIn?: boolean;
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
    const { pending: resetting, run } = useScheduleAction();

    const [ anchorEl, setAnchorEl ] = useState<HTMLElement | null>(null);
    const [ signingOut, startSignOut ] = useTransition();
    const isPending = resetting || signingOut;
    const closeMenu = () => setAnchorEl(null);

    function handleResetDashboard() {
        closeMenu();
        if (isPending)
            return;
        run(resetOverviewActionTiles, {
            errorMessage: 'Unable to reset dashboard.',
            refresh: true,
            successMessage: 'Dashboard tiles restored',
            toastKey: 'account-feedback',
        });
    }

    function handleSignOut() {
        closeMenu();
        if (isPending)
            return;

        startSignOut(async () => {
            try {
                const response = await signOutAction();
                if (!response.success) {
                    showToast({
                        durationMs: 2500,
                        key: 'account-feedback',
                        message: 'Unable to sign out.',
                        tone: 'error',
                    });
                    return;
                }

                SearchClientCache.getInstance().clear();
                try {
                    await clearOfflineScheduleCache();
                } catch {
                    // Ignore offline cache cleanup failures during sign-out.
                }
                window.location.href = response.returnUrl ?? '/';
            } catch {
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

    const renderEventItem = (slug: string, item: EventMenuItem) => (
        <MenuItem key={item.segment} component={Link} href={getSchedulePath(slug, item.segment)}
                  onClick={closeMenu}>
            <ListItemIcon>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label} />
        </MenuItem>
    );

    const renderActionItem = (
        icon: React.ReactNode, label: string, onClick: () => void, disabled?: boolean) => (
        <MenuItem disabled={disabled} onClick={onClick}>
            <ListItemIcon>{icon}</ListItemIcon>
            <ListItemText primary={label} />
        </MenuItem>
    );

    const showResetDashboard = !!eventSlug && !!hasDismissedTiles;

    return (
        <>
            <IconButton aria-expanded={Boolean(anchorEl)} aria-haspopup="menu"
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
                  onClose={closeMenu}
                  open={!!anchorEl}
                  slotProps={{ list: { dense: true }, paper: { sx: { minWidth: 175 } } }}
                  transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
                <ColorSchemeToggle />
                <Divider sx={{ mb: 0.5, mt: 1 }} />
                { !!eventSlug && personalItems.map(item => renderEventItem(eventSlug, item)) }
                { !!eventSlug && personalItems.length > 0 && <Divider sx={{ my: 0.5 }} /> }
                { canInstall && renderActionItem(
                    <InstallMobileIcon fontSize="small" />, 'Install app…',
                    () => { closeMenu(); void install(); }) }
                { showResetDashboard && renderActionItem(
                    <RestartAltIcon fontSize="small" />, 'Reset dashboard',
                    handleResetDashboard, isPending) }
                { (canInstall || showResetDashboard) && <Divider sx={{ my: 0.5 }} /> }
                { !!eventSlug && portalItems.map(item => renderEventItem(eventSlug, item)) }
                { signedIn && renderActionItem(
                    <LogoutIcon fontSize="small" />, 'Sign out', handleSignOut, isPending) }
            </Menu>
        </>
    );
}

function ColorSchemeToggle() {
    const { mode, setMode } = useColorScheme();

    return (
        <SegmentedControl
            aria-label="Colour scheme"
            onChange={setMode}
            options={[
                { icon: <LightModeIcon fontSize="small" />, label: 'Light mode', value: 'light' },
                {
                    icon: <SettingsBrightnessIcon fontSize="small" />,
                    label: 'System colour scheme',
                    value: 'system',
                },
                { icon: <DarkModeIcon fontSize="small" />, label: 'Dark mode', value: 'dark' },
            ]}
            value={mode ?? 'dark'} />
    );
}
