// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useId, useOptimistic, useState, useTransition } from 'react';

import AlarmOffOutlinedIcon from '@mui/icons-material/AlarmOffOutlined';
import AlarmOutlinedIcon from '@mui/icons-material/AlarmOutlined';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CheckIcon from '@mui/icons-material/Check';
import Divider from '@mui/material/Divider';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import SmsOutlinedIcon from '@mui/icons-material/SmsOutlined';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import {
    type ReminderChannel, getReminderChannelLabel, isPhoneReminderChannel,
} from '@lib/reminders/ReminderChannels';
import { pluralize } from '../lib/format';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { updateReminderChannel } from './VolunteerReminderActions';

/**
 * Configuration passed from `<VolunteerSchedulePage>` to `<VolunteerRemindersMenu>`.
 */
export interface VolunteerRemindersConfig {
    channel: ReminderChannel;
    emailEnabled: boolean;
    hasEmail: boolean;
    hasPhoneNumber: boolean;
    hasScheduledItems: boolean;
    includeFavourites: boolean;
    leadMinutes: number;
    smsEnabled: boolean;
    whatsappEnabled: boolean;
}

/**
 * Props accepted by the `<VolunteerRemindersMenu>` component.
 */
interface VolunteerRemindersMenuProps {
    config: VolunteerRemindersConfig;
    eventSlug: string;
}

const kChannelDescriptors: readonly {
    Icon: typeof AlarmOffOutlinedIcon;
    label: string;
    missingHint?: string;
    requires?: 'email' | 'phone';
    value: ReminderChannel;
}[] = [
    { Icon: AlarmOffOutlinedIcon, label: 'Off', value: 'off' },
    {
        Icon: EmailOutlinedIcon,
        label: 'E-mail',
        missingHint: 'No e-mail address on file',
        requires: 'email',
        value: 'email',
    },
    {
        Icon: SmsOutlinedIcon,
        label: 'SMS',
        missingHint: 'No phone number on file',
        requires: 'phone',
        value: 'sms',
    },
    {
        Icon: WhatsAppIcon,
        label: 'WhatsApp',
        missingHint: 'No phone number on file',
        requires: 'phone',
        value: 'whatsapp',
    },
];

/**
 * Header icon button and anchored channel-picker menu allowing the signed-in volunteer to opt in
 * to (or opt out of) upcoming shift and favourited-event reminders.
 */
export function VolunteerRemindersMenu(props: VolunteerRemindersMenuProps) {
    const { config, eventSlug } = props;

    const menuId = useId();
    const { showToast } = useScheduleToast();
    const [ anchorEl, setAnchorEl ] = useState<HTMLElement | null>(null);
    const [ channel, setOptimisticChannel ] = useOptimistic(config.channel);
    const [ isPending, startTransition ] = useTransition();

    const menuOpen = !!anchorEl;
    const options = menuOpen
        ? kChannelDescriptors
            .filter(item => item.value === 'off' || config[`${item.value}Enabled`])
            .map(item => ({
                ...item,
                disabled: item.requires === 'email'
                    ? !config.hasEmail
                    : (item.requires === 'phone' ? !config.hasPhoneNumber : false),
            }))
        : [];

    const scopeLabel = config.includeFavourites
        ? 'shifts and favourited events'
        : 'assigned shifts';
    const emptyScheduleHint = config.includeFavourites
        ? 'Starts automatically once shifts or favourites are scheduled.'
        : 'Starts automatically once your shifts are scheduled.';

    const usesPhone = isPhoneReminderChannel(channel);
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

        startTransition(async () => {
            setOptimisticChannel(nextChannel);
            try {
                const result = await updateReminderChannel(eventSlug, nextChannel);
                if (!result.success) {
                    showToast({
                        durationMs: 4000,
                        key: 'volunteer-reminders',
                        message: result.error ?? 'Unable to update your reminder preference.',
                        tone: 'error',
                    });
                }
            } catch {
                showToast({
                    durationMs: 4000,
                    key: 'volunteer-reminders',
                    message: 'Unable to update your reminder preference.',
                    tone: 'error',
                });
            }
        });
    }

    return (
        <>
            <Tooltip title={`Reminders: ${getReminderChannelLabel(channel)}`}>
                <span>
                    <IconButton
                        aria-controls={menuOpen ? menuId : undefined}
                        aria-expanded={menuOpen}
                        aria-haspopup="menu"
                        aria-label={`Reminders: ${getReminderChannelLabel(channel)}`}
                        color={channel !== 'off' ? 'primary' : 'default'}
                        disabled={isPending}
                        onClick={handleOpenMenu}>
                        <Badge
                            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                            badgeContent={channel !== 'off' ? (
                                <CheckCircleIcon
                                    color="primary"
                                    sx={{
                                        bgcolor: { xs: 'background.default', md: 'm3.sheet' },
                                        borderRadius: '50%',
                                        fontSize: '0.85rem',
                                    }} />
                            ) : undefined}
                            overlap="circular">
                            <AlarmOutlinedIcon />
                        </Badge>
                    </IconButton>
                </span>
            </Tooltip>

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
                        {pluralize(config.leadMinutes, 'minute')} before {scopeLabel}.
                    </Typography>
                    { !config.hasScheduledItems &&
                        <Typography
                            color="textSecondary"
                            component="div"
                            sx={{ mt: 0.5 }}
                            variant="caption">
                            {emptyScheduleHint}
                        </Typography> }
                    { channel !== 'off' && !hasDestination &&
                        <Typography
                            color="warning"
                            component="div"
                            sx={{ mt: 0.5 }}
                            variant="caption">
                            No {missingAddressLabel} on file; reminders are paused.
                        </Typography> }
                </Box>

                <Divider sx={{ mb: 0.5 }} />

                { options.map(({ Icon, disabled, label, missingHint, value }) => (
                    <MenuItem
                        disabled={disabled}
                        key={value}
                        onClick={() => handleSelectChannel(value)}
                        selected={channel === value}>
                        <ListItemIcon>
                            <Icon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText
                            primary={label}
                            secondary={disabled ? missingHint : undefined} />
                        { channel === value &&
                            <CheckIcon color="primary" fontSize="small" sx={{ ml: 1.5 }} /> }
                    </MenuItem>
                )) }
            </Menu>
        </>
    );
}
