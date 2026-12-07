// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useId, useState, useTransition } from 'react';

import Box from '@mui/material/Box';
import CheckIcon from '@mui/icons-material/Check';
import Divider from '@mui/material/Divider';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import NotificationsOffOutlinedIcon from '@mui/icons-material/NotificationsOffOutlined';
import SmsOutlinedIcon from '@mui/icons-material/SmsOutlined';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { styled } from '@mui/material/styles';

import { OverflowPillButton } from '../components/OverflowPillButton';
import { mixColor } from '../lib/scheduleStyles';

import { updateReminderChannel } from './VolunteerReminderActions';

/**
 * Reminder delivery channel selectable by a volunteer.
 */
export type ReminderChannel = 'off' | 'email' | 'sms' | 'whatsapp';

/**
 * Configuration passed from `<VolunteerSchedulePage>` to `<VolunteerRemindersCard>`.
 */
export interface VolunteerRemindersConfig {
    channel: ReminderChannel;
    emailEnabled: boolean;
    hasEmail: boolean;
    hasPhoneNumber: boolean;
    includeFavourites: boolean;
    leadMinutes: number;
    smsEnabled: boolean;
    whatsappEnabled: boolean;
}

/**
 * Props accepted by the `<VolunteerRemindersCard>` component.
 */
interface VolunteerRemindersCardProps {
    config: VolunteerRemindersConfig;
    eventSlug: string;
}

interface ChannelOption {
    disabled: boolean;
    label: string;
    missingHint?: string;
    value: ReminderChannel;
}

/**
 * Human-readable label for a reminder delivery channel.
 */
function getChannelLabel(channel: ReminderChannel): string {
    switch (channel) {
        case 'email':
            return 'E-mail';
        case 'sms':
            return 'SMS';
        case 'whatsapp':
            return 'WhatsApp';
        case 'off':
            return 'Off';
    }
}

/**
 * Icon representing a reminder delivery channel inside the picker menu.
 */
function ChannelIcon(props: { channel: ReminderChannel }) {
    switch (props.channel) {
        case 'email':
            return <EmailOutlinedIcon fontSize="small" />;
        case 'sms':
            return <SmsOutlinedIcon fontSize="small" />;
        case 'whatsapp':
            return <WhatsAppIcon fontSize="small" />;
        case 'off':
            return <NotificationsOffOutlinedIcon fontSize="small" />;
    }
}

/**
 * Builds the ordered list of selectable reminder channel menu options based on enabled settings.
 */
function buildChannelOptions(config: VolunteerRemindersConfig): ChannelOption[] {
    const options: ChannelOption[] = [
        { disabled: false, label: 'Off', value: 'off' },
    ];

    if (config.emailEnabled) {
        options.push({
            disabled: !config.hasEmail,
            label: 'E-mail',
            missingHint: 'No e-mail address on file',
            value: 'email',
        });
    }

    if (config.smsEnabled) {
        options.push({
            disabled: !config.hasPhoneNumber,
            label: 'SMS',
            missingHint: 'No phone number on file',
            value: 'sms',
        });
    }

    if (config.whatsappEnabled) {
        options.push({
            disabled: !config.hasPhoneNumber,
            label: 'WhatsApp',
            missingHint: 'No phone number on file',
            value: 'whatsapp',
        });
    }

    return options;
}

/**
 * Header action pill and anchored channel-picker menu allowing the signed-in volunteer to opt in
 * to (or opt out of) upcoming shift and favourited-event reminders.
 */
export function VolunteerRemindersCard(props: VolunteerRemindersCardProps) {
    const { config, eventSlug } = props;

    const menuId = useId();
    const [ anchorEl, setAnchorEl ] = useState<HTMLElement | null>(null);
    const [ channel, setChannel ] = useState<ReminderChannel>(config.channel);
    const [ error, setError ] = useState<string | undefined>();
    const [ isPending, startTransition ] = useTransition();

    const menuOpen = !!anchorEl;
    const options = buildChannelOptions(config);

    const minuteLabel = config.leadMinutes === 1 ? 'minute' : 'minutes';
    const scopeLabel = config.includeFavourites
        ? 'shifts and favourited events'
        : 'assigned shifts';

    const usesPhone = channel === 'sms' || channel === 'whatsapp';
    const hasDestination = usesPhone ? config.hasPhoneNumber : config.hasEmail;
    const missingAddressLabel = usesPhone ? 'phone number' : 'e-mail address';

    function handleOpenMenu(event: React.MouseEvent<HTMLElement>) {
        if (!isPending)
            setAnchorEl(event.currentTarget);
    }

    function handleCloseMenu() {
        setAnchorEl(null);
    }

    function handleSelectChannel(nextChannel: ReminderChannel) {
        setAnchorEl(null);
        if (nextChannel === channel || isPending)
            return;

        const previousChannel = channel;
        setChannel(nextChannel);
        setError(undefined);

        startTransition(async () => {
            try {
                const result = await updateReminderChannel(eventSlug, nextChannel);
                if (!result.success) {
                    setChannel(previousChannel);
                    setError(result.error ?? 'Unable to update your reminder preference.');
                }
            } catch {
                setChannel(previousChannel);
                setError('Unable to update your reminder preference.');
            }
        });
    }

    return (
        <>
            <ChannelTriggerButton
                active={channel !== 'off'}
                aria-controls={menuOpen ? menuId : undefined}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label={`Reminders: ${getChannelLabel(channel)}`}
                disabled={isPending}
                onClick={handleOpenMenu}
                type="button">
                { channel !== 'off' && <NotificationsActiveOutlinedIcon fontSize="small" /> }
                { channel === 'off' && <NotificationsNoneOutlinedIcon fontSize="small" /> }
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                    Reminders:{' '}
                </Box>
                <span>{getChannelLabel(channel)}</span>
                <ChevronIcon expanded={menuOpen} fontSize="small" />
            </ChannelTriggerButton>

            <Menu
                anchorEl={anchorEl}
                anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                id={menuId}
                onClose={handleCloseMenu}
                open={menuOpen}
                slotProps={{ list: { dense: true }, paper: { sx: { width: 240 } } }}
                transformOrigin={{ horizontal: 'right', vertical: 'top' }}>
                <Box sx={{ px: 2, py: 1 }}>
                    <Typography color="primary" component="div" variant="subtitle2">
                        Reminders
                    </Typography>
                    <Typography color="textSecondary" component="div" variant="caption">
                        {config.leadMinutes} {minuteLabel} before {scopeLabel}.
                    </Typography>
                    { channel !== 'off' && !hasDestination &&
                        <Typography
                            color="warning"
                            component="div"
                            sx={{ mt: 0.5 }}
                            variant="caption">
                            No {missingAddressLabel} on file — reminders are paused.
                        </Typography> }
                </Box>

                <Divider sx={{ mb: 0.5 }} />

                { options.map(option => (
                    <ChannelMenuItem
                        disabled={option.disabled}
                        key={option.value}
                        onClick={() => handleSelectChannel(option.value)}
                        selected={channel === option.value}>
                        <ListItemIcon>
                            <ChannelIcon channel={option.value} />
                        </ListItemIcon>
                        <ListItemText
                            primary={option.label}
                            secondary={option.disabled ? option.missingHint : undefined} />
                        { channel === option.value &&
                            <CheckIcon color="primary" fontSize="small" sx={{ ml: 1.5 }} /> }
                    </ChannelMenuItem>
                )) }
            </Menu>

            <Snackbar
                autoHideDuration={4000}
                message={error}
                onClose={() => setError(undefined)}
                open={!!error} />
        </>
    );
}

const ChannelTriggerButton = styled(OverflowPillButton, {
    shouldForwardProp: prop => prop !== 'active',
})<{ active: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        flexShrink: 0,
        gap: theme.spacing(0.5),
        padding: theme.spacing(0.625, 1, 0.625, 1.25),
        '& .MuiSvgIcon-root': {
            fontSize: '1rem',
        },
        variants: [
            {
                props: { active: false },
                style: {
                    backgroundColor: mixColor(palette.text.secondary, 12),
                    color: palette.text.secondary,
                    '&:hover': {
                        backgroundColor: mixColor(palette.text.secondary, 20),
                        color: palette.text.primary,
                    },
                },
            },
        ],
    };
});

const ChannelMenuItem = styled(MenuItem)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        '&:hover': {
            backgroundColor: mixColor(palette.primary.main, 12),
        },
        '&.Mui-selected': {
            backgroundColor: mixColor(palette.primary.main, 18),
        },
        '&.Mui-selected:hover': {
            backgroundColor: mixColor(palette.primary.main, 24),
        },
    };
});

const ChevronIcon = styled(ExpandMoreIcon, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ theme }) => ({
    opacity: 0.8,
    transform: 'rotate(0deg)',
    transition: theme.transitions.create('transform', {
        duration: theme.transitions.duration.shorter,
    }),
    variants: [
        {
            props: { expanded: true },
            style: {
                transform: 'rotate(180deg)',
            },
        },
    ],
}));
