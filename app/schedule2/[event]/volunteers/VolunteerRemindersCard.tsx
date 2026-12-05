// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useId, useState, useTransition } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { IconBadge } from '../components/IconBadge';
import { PillBadge } from '../components/PillBadge';
import { mixColor } from '../lib/scheduleStyles';

import { kCardBorderRadiusPx, kPillBorderRadius } from '../Constants';

import { updateReminderChannel, updateReminderExpanded } from './VolunteerReminderActions';

/**
 * Reminder delivery channel selectable by a volunteer.
 */
export type ReminderChannel = 'off' | 'email' | 'sms';

/**
 * Configuration passed from `<VolunteerSchedulePage>` to `<VolunteerRemindersCard>`.
 */
export interface VolunteerRemindersConfig {
    channel: ReminderChannel;
    defaultExpanded: boolean;
    emailAddress?: string;
    includeFavourites: boolean;
    leadMinutes: number;
    phoneNumber?: string;
}

/**
 * Props accepted by the `<VolunteerRemindersCard>` component.
 */
interface VolunteerRemindersCardProps {
    config: VolunteerRemindersConfig;
    eventSlug: string;
}

/**
 * Human-readable label for a reminder delivery channel.
 */
function getChannelLabel(channel: ReminderChannel): string {
    switch (channel) {
        case 'email':
            return 'Email';
        case 'sms':
            return 'SMS';
        case 'off':
            return 'Off';
    }
}

/**
 * Collapsible Material Design 3 card allowing the signed-in volunteer to opt in to (or opt out of)
 * upcoming shift and favourited-event reminders via Email or SMS. Remembers its collapsed/expanded
 * state in `tUsersSettings`.
 */
export function VolunteerRemindersCard(props: VolunteerRemindersCardProps) {
    const { config, eventSlug } = props;

    const panelId = useId();
    const [ channel, setChannel ] = useState<ReminderChannel>(config.channel);
    const [ expanded, setExpanded ] = useState<boolean>(config.defaultExpanded);
    const [ error, setError ] = useState<string | undefined>();
    const [ isPending, startTransition ] = useTransition();

    const scopeLabel = config.includeFavourites
        ? 'shifts and favourited events'
        : 'assigned shifts';

    const destination = channel === 'sms' ? config.phoneNumber : config.emailAddress;
    const missingAddressLabel = channel === 'sms' ? 'phone number' : 'e-mail address';

    function handleToggleExpanded() {
        const nextExpanded = !expanded;
        setExpanded(nextExpanded);

        void updateReminderExpanded(eventSlug, nextExpanded).catch(() => {});
    }

    function handleSelectChannel(nextChannel: ReminderChannel) {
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

    const channelOptions: {
        disabled: boolean;
        label: string;
        value: ReminderChannel;
    }[] = [
        { disabled: false, label: 'Off', value: 'off' },
        { disabled: !config.emailAddress, label: 'Email', value: 'email' },
        { disabled: !config.phoneNumber, label: 'SMS', value: 'sms' },
    ];

    function handleRadioKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
            return;

        const enabledOptions = channelOptions.filter(option => !option.disabled);
        const currentIndex = enabledOptions.findIndex(option => option.value === channel);
        if (currentIndex === -1 || enabledOptions.length <= 1)
            return;

        event.preventDefault();
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        const nextIndex = (currentIndex + delta + enabledOptions.length) % enabledOptions.length;
        handleSelectChannel(enabledOptions[nextIndex].value);
    }

    return (
        <CardRoot>
            <CardHeaderButton
                aria-controls={panelId}
                aria-expanded={expanded}
                onClick={handleToggleExpanded}
                type="button">
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <IconBadge size="sm" tone={channel !== 'off' ? 'secondary' : 'muted'}>
                        { channel !== 'off' && <NotificationsActiveOutlinedIcon fontSize="small" /> }
                        { channel === 'off' && <NotificationsNoneOutlinedIcon fontSize="small" /> }
                    </IconBadge>
                    <Typography color="primary" component="div" variant="subtitle2" noWrap>
                        Reminders
                    </Typography>
                </Stack>

                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
                    <PillBadge
                        color={channel !== 'off' ? 'primary' : 'secondary'}
                        label={getChannelLabel(channel)}
                        size="small"
                        title={`Reminders: ${getChannelLabel(channel)}`} />
                    <ChevronIcon expanded={expanded} fontSize="small" />
                </Stack>
            </CardHeaderButton>

            <Collapse id={panelId} in={expanded}>
                <Stack spacing={1.25} sx={{ px: 1.5, pb: 1.5, pt: 0.25 }}>
                    <SegmentedTrack aria-label="Reminder channel" role="radiogroup">
                        { channelOptions.map(option => (
                            <SegmentButton
                                key={option.value}
                                aria-checked={channel === option.value}
                                disabled={option.disabled || isPending}
                                onClick={() => handleSelectChannel(option.value)}
                                onKeyDown={handleRadioKeyDown}
                                role="radio"
                                selected={channel === option.value}
                                tabIndex={channel === option.value ? 0 : -1}
                                type="button">
                                {option.label}
                            </SegmentButton>
                        )) }
                    </SegmentedTrack>

                    { channel === 'off' &&
                        <Typography color="textSecondary" variant="caption">
                            Get notified {config.leadMinutes} minutes before {scopeLabel}.
                        </Typography> }

                    { channel !== 'off' && !!destination &&
                        <Typography color="textSecondary" variant="caption">
                            Sending to{' '}
                            <Box component="span" sx={{ color: 'text.primary', fontWeight: 500 }}>
                                {destination}
                            </Box>
                            {' '}· {config.leadMinutes} min before {scopeLabel}.
                        </Typography> }

                    { channel !== 'off' && !destination &&
                        <Typography color="warning" variant="caption">
                            No {missingAddressLabel} on file — reminders are paused until you
                            update your profile or switch channel.
                        </Typography> }

                    { !config.phoneNumber && channel !== 'sms' &&
                        <Typography color="textSecondary" variant="caption">
                            Add a phone number to your profile to enable SMS reminders.
                        </Typography> }

                    { !!error &&
                        <Typography color="error" variant="caption">
                            {error}
                        </Typography> }
                </Stack>
            </Collapse>
        </CardRoot>
    );
}

const CardRoot = styled('section')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: mixColor(palette.primary.main, 12, palette.m3.sheet),
        borderRadius: kCardBorderRadiusPx,
        overflow: 'hidden',
    };
});

const CardHeaderButton = styled(ButtonBase)(({ theme }) => ({
    alignItems: 'center',
    display: 'flex',
    gap: theme.spacing(1.5),
    justifyContent: 'space-between',
    padding: theme.spacing(1.5),
    textAlign: 'left',
    width: '100%',
}));

const ChevronIcon = styled(ExpandMoreIcon, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ theme }) => ({
    color: (theme.vars || theme).palette.text.secondary,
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

const SegmentedTrack = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.background.paper,
        borderRadius: kPillBorderRadius,
        display: 'grid',
        gap: theme.spacing(0.5),
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        padding: theme.spacing(0.5),
    };
});

const SegmentButton = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'selected',
})<{ selected: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        ...theme.typography.caption,
        backgroundColor: 'transparent',
        borderRadius: kPillBorderRadius,
        color: palette.text.secondary,
        fontWeight: 600,
        paddingBlock: theme.spacing(0.75),
        paddingInline: theme.spacing(1.5),
        transition: theme.transitions.create([ 'background-color', 'color' ], {
            duration: theme.transitions.duration.shortest,
        }),
        '&:disabled': {
            opacity: 0.4,
        },
        variants: [
            {
                props: { selected: true },
                style: {
                    backgroundColor: palette.primary.main,
                    color: palette.primary.contrastText,
                },
            },
        ],
    };
});
