// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useId, useOptimistic, useState, useSyncExternalStore } from 'react';

import AddCircleIcon from '@mui/icons-material/AddCircle';
import AlarmOffOutlinedIcon from '@mui/icons-material/AlarmOffOutlined';
import AlarmOutlinedIcon from '@mui/icons-material/AlarmOutlined';
import Box from '@mui/material/Box';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import Divider from '@mui/material/Divider';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import MuiBadge from '@mui/material/Badge';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import SmsOutlinedIcon from '@mui/icons-material/SmsOutlined';
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import { type ReminderChannel, getReminderChannelLabel, isPhoneReminderChannel }
    from '@lib/reminders/ReminderChannels';
import { Badge } from '../components/Badge';
import { copyTextToClipboard } from '../lib/clipboard';
import { pluralize } from '../lib/format';
import { useScheduleAction } from '../lib/useScheduleAction';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { updateReminderChannel } from './VolunteerReminderActions';

const kApplePlatformPattern = /iPhone|iPad|iPod|Macintosh/i;
const kNoopSubscribe = () => () => {};
const kServerApplePlatform = () => false;

/**
 * Configuration passed from `<VolunteerSchedulePage>` to `<VolunteerRemindersMenu>`.
 */
export interface VolunteerRemindersConfig {
    channel: ReminderChannel;
    emailEnabled: boolean;
    hasEmail: boolean;
    hasPhoneNumber: boolean;
    hasScheduledItems: boolean;
    hasShifts?: boolean;
    includeFavourites: boolean;
    leadMinutes: number;
    smsEnabled: boolean;
    whatsappEnabled: boolean;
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

interface AnchoredHeaderMenuProps {
    anchorEl: HTMLElement | null;
    color?: 'default' | 'primary';
    disabled?: boolean;
    header: React.ReactNode;
    icon: React.ReactNode;
    label: string;
    onClose: () => void;
    onOpen: (event: React.MouseEvent<HTMLElement>) => void;
    width: number;
}

function AnchoredHeaderMenu(props: React.PropsWithChildren<AnchoredHeaderMenuProps>) {
    const { anchorEl, children, color, disabled, header, icon, label, onClose, onOpen,
        width } = props;
    const menuId = useId();
    const open = !!anchorEl;

    const button = (
        <IconButton
            aria-controls={open ? menuId : undefined}
            aria-expanded={open}
            aria-haspopup="menu"
            aria-label={label}
            color={color}
            disabled={disabled}
            onClick={onOpen}>
            {icon}
        </IconButton>
    );

    return (
        <>
            <Tooltip title={label}>
                { disabled !== undefined ? <span>{button}</span> : button }
            </Tooltip>

            <Menu
                anchorEl={anchorEl}
                anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                id={menuId}
                onClose={onClose}
                open={open}
                slotProps={{ list: { dense: true }, paper: { sx: { width } } }}
                transformOrigin={{ horizontal: 'right', vertical: 'top' }}>
                <Box sx={{ px: 1.5, pt: 0.5, pb: 1 }}>{header}</Box>
                <Divider sx={{ mb: 0.5 }} />
                {children}
            </Menu>
        </>
    );
}

/**
 * Header icon button and anchored subscription menu allowing the signed-in volunteer to subscribe
 * to their live ICS schedule feed, styled to match `<VolunteerRemindersMenu>`.
 */
export function VolunteerCalendarMenu(props: {
    hasShifts?: boolean;
    subscriptionPath: string;
}) {
    const { hasShifts = true, subscriptionPath } = props;

    const applePlatform = useSyncExternalStore(
        kNoopSubscribe,
        () => kApplePlatformPattern.test(navigator.userAgent),
        kServerApplePlatform);
    const { showToast } = useScheduleToast();
    const [ anchorEl, setAnchorEl ] = useState<HTMLElement | null>(null);
    const [ includeFavourites, setIncludeFavourites ] = useState(true);

    const effectiveIncludeFavourites = !hasShifts || includeFavourites;
    const resolvedPath = effectiveIncludeFavourites ? `${subscriptionPath}&f=1` : subscriptionPath;
    const primaryActionLabel = applePlatform ? 'Open in Apple Calendar' : 'Add to Google Calendar';
    const scopeLabel = !hasShifts
        ? 'favourited events'
        : (effectiveIncludeFavourites ? 'shifts and favourited events' : 'assigned shifts');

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
        const copied = await copyTextToClipboard(`${window.location.origin}${resolvedPath}`);
        showToast({
            durationMs: 4000,
            key: 'volunteer-calendar',
            message: copied ? 'Subscription link copied' : 'Unable to copy subscription link',
            tone: copied ? 'success' : 'error',
        });
    }

    return (
        <AnchoredHeaderMenu
            anchorEl={anchorEl}
            header={
                <>
                    <Typography color="primary" component="div" variant="subtitle2">
                        Calendar
                    </Typography>
                    <Typography color="textSecondary" component="div" variant="caption">
                        Includes {scopeLabel}.
                    </Typography>
                </>
            }
            icon={
                <MuiBadge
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
                </MuiBadge>
            }
            label="Subscribe to calendar"
            onClose={() => setAnchorEl(null)}
            onOpen={event => setAnchorEl(event.currentTarget)}
            width={280}>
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
        </AnchoredHeaderMenu>
    );
}

/**
 * Header icon button and anchored channel-picker menu allowing the signed-in volunteer to opt in
 * to (or opt out of) upcoming shift and favourited-event reminders.
 */
export function VolunteerRemindersMenu(props: {
    config: VolunteerRemindersConfig;
    eventSlug: string;
}) {
    const { config, eventSlug } = props;

    const [ anchorEl, setAnchorEl ] = useState<HTMLElement | null>(null);
    const [ channel, setOptimisticChannel ] = useOptimistic(config.channel);
    const { pending: isPending, run } = useScheduleAction();

    const options = anchorEl
        ? kChannelDescriptors
            .filter(item => item.value === 'off' || config[`${item.value}Enabled`])
            .map(item => ({
                ...item,
                disabled: item.requires === 'email'
                    ? !config.hasEmail
                    : (item.requires === 'phone' ? !config.hasPhoneNumber : false),
            }))
        : [];

    const hasShifts = config.hasShifts ?? true;
    const scopeLabel = config.includeFavourites
        ? (hasShifts ? 'shifts and favourited events' : 'favourited events')
        : 'assigned shifts';
    const emptyScheduleHint = config.includeFavourites
        ? (hasShifts
            ? 'Starts automatically once shifts or favourites are scheduled.'
            : 'Starts automatically once you favourite events.')
        : 'Starts automatically once your shifts are scheduled.';

    const usesPhone = isPhoneReminderChannel(channel);
    const hasDestination = usesPhone ? config.hasPhoneNumber : config.hasEmail;
    const missingAddressLabel = usesPhone ? 'phone number' : 'e-mail address';

    function handleSelectChannel(nextChannel: ReminderChannel) {
        setAnchorEl(null);
        if (nextChannel === channel)
            return;

        run(() => updateReminderChannel(eventSlug, nextChannel), {
            errorMessage: 'Unable to update your reminder preference.',
            guardPending: true,
            onStart: () => setOptimisticChannel(nextChannel),
            successMessage: nextChannel === 'off'
                ? 'Reminders turned off'
                : `Reminders set to ${getReminderChannelLabel(nextChannel)}`,
            toastKey: 'volunteer-reminders',
        });
    }

    return (
        <AnchoredHeaderMenu
            anchorEl={anchorEl}
            color={channel !== 'off' ? 'primary' : 'default'}
            disabled={isPending}
            header={
                <>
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
                </>
            }
            icon={
                <Badge
                    severity="primary"
                    surface="header"
                    variant="dot"
                    visible={channel !== 'off'}>
                    <AlarmOutlinedIcon />
                </Badge>
            }
            label={`Reminders: ${getReminderChannelLabel(channel)}`}
            onClose={() => setAnchorEl(null)}
            onOpen={event => {
                if (!isPending)
                    setAnchorEl(event.currentTarget);
            }}
            width={240}>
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
                        <CheckIcon color="inherit" fontSize="small" sx={{ ml: 1.5 }} /> }
                </MenuItem>
            )) }
        </AnchoredHeaderMenu>
    );
}
