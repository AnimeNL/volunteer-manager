// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';

import type SvgIcon from '@mui/material/SvgIcon';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import CloseIcon from '@mui/icons-material/Close';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { IconBadge } from '../components/IconBadge';
import { InteractiveSurface } from '../components/InteractiveSurface';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

import { dismissOverviewArrivalCard } from './OverviewActions';

/**
 * Metadata describing a single pre-arrival destination inside `<OverviewArrivalCard>`.
 */
interface ArrivalItem {
    href: string;
    icon: typeof SvgIcon;
    id: 'hotel' | 'ticket';
    label: string;
}

/**
 * Props accepted by the `<OverviewArrivalCard>` component.
 */
interface OverviewArrivalCardProps {
    /**
     * Slug of the active event used to build destination URLs.
     */
    eventSlug: string;

    /**
     * Whether the signed-in volunteer has at least one hotel booking for this event.
     */
    hasHotel: boolean;

    /**
     * Whether the signed-in volunteer has a festival ticket for this event.
     */
    hasTicket: boolean;
}

/**
 * Unified green-tinted pre-arrival card displaying Ticket and Hotel links with a single shared
 * dismiss control. Designed to be dismissed in one tap once the volunteer has arrived on site.
 */
export function OverviewArrivalCard(props: OverviewArrivalCardProps) {
    const { eventSlug, hasHotel, hasTicket } = props;
    const router = useRouter();
    const [ dismissed, setDismissed ] = useState<boolean>(false);
    const [ , startTransition ] = useTransition();
    const inFlightRef = useRef<boolean>(false);

    if (dismissed || (!hasTicket && !hasHotel))
        return null;

    const items: ArrivalItem[] = [];
    if (hasTicket) {
        items.push({
            href: getSchedulePath(eventSlug, '/ticket'),
            icon: ConfirmationNumberOutlinedIcon,
            id: 'ticket',
            label: 'Ticket',
        });
    }
    if (hasHotel) {
        items.push({
            href: getSchedulePath(eventSlug, '/hotel'),
            icon: HotelOutlinedIcon,
            id: 'hotel',
            label: 'Hotel',
        });
    }

    function handleDismiss() {
        if (inFlightRef.current)
            return;

        inFlightRef.current = true;
        setDismissed(true);

        startTransition(async () => {
            try {
                const response = await dismissOverviewArrivalCard();
                if (response.success)
                    router.refresh();
                else
                    setDismissed(false);
            } catch {
                setDismissed(false);
            } finally {
                inFlightRef.current = false;
            }
        });
    }

    const iconSurface = {
        background: mixColor('var(--mui-palette-secondary-contrastText)', 14),
        color: 'var(--mui-palette-secondary-contrastText)',
    };

    return (
        <ArrivalCardContainer>
            <Box sx={{
                display: 'grid',
                flex: '1 1 auto',
                gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
                minWidth: 0,
            }}>
                { items.map((item, index) => {
                    const Icon = item.icon;
                    return (
                        <ArrivalSegment
                            key={item.id}
                            divided={index > 0}
                            href={item.href}
                            surface="none">
                            <ArrivalWatermark aria-hidden="true" data-arrival-watermark="">
                                <Icon sx={{ fontSize: 'inherit' }} />
                            </ArrivalWatermark>
                            <Stack
                                direction="row"
                                spacing={1.25}
                                sx={{
                                    alignItems: 'center',
                                    minWidth: 0,
                                    position: 'relative',
                                    width: '100%',
                                    zIndex: 1,
                                }}>
                                <IconBadge size="sm" surface={iconSurface}>
                                    <Icon fontSize="small" />
                                </IconBadge>
                                <Stack
                                    direction="row"
                                    spacing={0.5}
                                    sx={{ alignItems: 'center', minWidth: 0 }}>
                                    <Typography noWrap sx={{ lineHeight: 1.2 }} variant="subtitle2">
                                        {item.label}
                                    </Typography>
                                    <ArrowForwardIcon
                                        data-arrival-arrow=""
                                        fontSize="inherit"
                                        sx={{
                                            flexShrink: 0,
                                            opacity: 0.72,
                                            transition:
                                                'opacity 200ms ease-out, transform 200ms ease-out',
                                        }} />
                                </Stack>
                            </Stack>
                        </ArrivalSegment>
                    );
                }) }
            </Box>
            <ArrivalDismissSlot>
                <IconButton
                    aria-label="Dismiss pre-arrival links"
                    onClick={handleDismiss}
                    size="small"
                    sx={{ color: 'inherit', opacity: 0.75, '&:hover': { opacity: 1 } }}>
                    <CloseIcon fontSize="small" />
                </IconButton>
            </ArrivalDismissSlot>
        </ArrivalCardContainer>
    );
}

const ArrivalCardContainer = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'stretch',
        backgroundColor: palette.secondary.main,
        borderRadius: theme.shape.borderRadius,
        color: palette.secondary.contrastText,
        display: 'flex',
        overflow: 'hidden',
    };
});

const ArrivalSegment = styled(InteractiveSurface, {
    shouldForwardProp: prop => prop !== 'divided',
})<{ divided: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderRadius: 0,
        color: 'inherit',
        display: 'flex',
        isolation: 'isolate',
        minHeight: 52,
        minWidth: 0,
        overflow: 'hidden',
        padding: theme.spacing(1.125, 1.5),
        position: 'relative',
        textAlign: 'left',
        textDecoration: 'none',
        width: '100%',

        variants: [
            {
                props: { divided: true },
                style: {
                    borderLeft: `1px solid ${mixColor(palette.secondary.contrastText, 14)}`,
                },
            },
        ],

        '&::after': {
            backgroundColor: 'transparent',
            content: '""',
            inset: 0,
            pointerEvents: 'none',
            position: 'absolute',
            transition: theme.transitions.create('background-color', {
                duration: theme.transitions.duration.shorter,
            }),
            zIndex: 2,
        },

        '&:hover': {
            '&::after': {
                backgroundColor: palette.action.hover,
            },
            '& [data-arrival-arrow]': {
                opacity: 1,
                transform: 'translateX(3px)',
            },
            '& [data-arrival-watermark]': {
                opacity: 0.16,
                transform: 'rotate(-3deg) scale(1.1)',
            },
        },

        '@media (prefers-reduced-motion: reduce)': {
            '&:hover': {
                '& [data-arrival-arrow]': {
                    transform: 'none',
                },
                '& [data-arrival-watermark]': {
                    transform: 'rotate(-10deg)',
                },
            },
        },
    };
});

const ArrivalWatermark = styled('div')({
    bottom: -10,
    display: 'flex',
    fontSize: '3.25rem',
    opacity: 0.08,
    pointerEvents: 'none',
    position: 'absolute',
    right: -4,
    transform: 'rotate(-10deg)',
    transition: 'opacity 300ms ease-out, transform 300ms ease-out',
    '@media (prefers-reduced-motion: reduce)': {
        transition: 'none',
    },
});

const ArrivalDismissSlot = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderLeft: `1px solid ${mixColor(palette.secondary.contrastText, 14)}`,
        display: 'flex',
        flexShrink: 0,
        padding: theme.spacing(0, 0.75),
    };
});
