// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { IconBadge } from '../../components/IconBadge';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { mixColor } from '../../lib/scheduleStyles';

import { kPillBorderRadius } from '../../Constants';

/**
 * Props accepted by the `<EventInfoTrigger>` component.
 */
interface EventInfoTriggerProps {
    adultsOnly?: boolean;
    description?: string;
    location?: string;
    maxVisitors?: number;
    title: string;
    url?: string;
}

/**
 * Clickable `<Header>` leading icon with a subtle corner info badge that opens a responsive
 * dialog/bottom sheet displaying the unwrapped title, location, tags, description snippet, and
 * optional AnimeCon website link.
 */
export function EventInfoTrigger(props: EventInfoTriggerProps) {
    const { adultsOnly, description, location, maxVisitors, title, url } = props;

    const [ open, setOpen ] = useState(false);
    const [ expanded, setExpanded ] = useState(false);
    const [ canExpand, setCanExpand ] = useState(false);
    const descriptionRef = useRef<HTMLParagraphElement | null>(null);

    useEffect(() => {
        if (!open || !description)
            return;

        const frame = requestAnimationFrame(() => {
            const element = descriptionRef.current;
            if (element && !expanded)
                setCanExpand(element.scrollHeight > element.clientHeight + 1);
        });

        return () => cancelAnimationFrame(frame);
    }, [ description, expanded, open ]);

    function handleClose() {
        setOpen(false);
        setExpanded(false);
        setCanExpand(false);
    }

    const additionalButtons = url ? (
        <Button
            component="a"
            endIcon={ <OpenInNewIcon fontSize="small" /> }
            href={url}
            rel="noopener noreferrer"
            size="small"
            target="_blank"
            variant="contained">
            AnimeCon website
        </Button>
    ) : undefined;

    return (
        <>
            <Tooltip title="Event details">
                <TriggerButton aria-label="Event details" onClick={() => setOpen(true)}>
                    <IconBadge size="lg">
                        <EventNoteOutlinedIcon />
                    </IconBadge>
                    <InfoPip aria-hidden="true">i</InfoPip>
                </TriggerButton>
            </Tooltip>

            <ResponsiveDialog
                additionalButtons={additionalButtons}
                maxWidth="sm"
                onClose={handleClose}
                open={open}
                title={title}>
                { !!location &&
                    <Stack
                        direction="row"
                        spacing={0.75}
                        sx={{ alignItems: 'center', color: 'text.secondary' }}>
                        <LocationOnOutlinedIcon fontSize="small" />
                        <Typography variant="body2">{location}</Typography>
                    </Stack> }
                { (adultsOnly || !!maxVisitors) &&
                    <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
                        { adultsOnly &&
                            <AdultsOnlyChip label="18+ Adults only" size="small" /> }
                        { !!maxVisitors &&
                            <CapacityChip label={`Max ${maxVisitors} visitors`} size="small" /> }
                    </Stack> }
                { !!description &&
                    <Stack spacing={1}>
                        <DescriptionText
                            ref={descriptionRef}
                            color="textSecondary"
                            expanded={expanded}
                            variant="body2">
                            {description}
                        </DescriptionText>
                        { canExpand &&
                            <ExpandChip
                                clickable
                                label={expanded ? 'Show less' : 'Read more'}
                                onClick={() => setExpanded(prev => !prev)}
                                size="small" /> }
                    </Stack> }
                { !description &&
                    <Alert severity="warning">
                        No description available for this event yet. A bit of a mystery!
                    </Alert> }
            </ResponsiveDialog>
        </>
    );
}

const TriggerButton = styled(ButtonBase)(({ theme }) => ({
    borderRadius: theme.shape.borderRadius,
    flexShrink: 0,
    position: 'relative',
    transition: 'filter 140ms ease, transform 140ms ease',
    [theme.breakpoints.up('md')]: {
        borderRadius: theme.spacing(0.75),
    },
    '&:hover': {
        filter: 'brightness(1.06)',
    },
    '&:active': {
        transform: 'scale(0.96)',
    },
}));

const InfoPip = styled('span')(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        alignItems: 'center',
        backgroundColor: palette.primary.main,
        border: `2px solid ${palette.background.default}`,
        borderRadius: kPillBorderRadius,
        bottom: -3,
        color: palette.primary.contrastText,
        display: 'flex',
        fontSize: 11,
        fontWeight: 700,
        height: 18,
        justifyContent: 'center',
        lineHeight: 1,
        position: 'absolute',
        right: -3,
        width: 18,
        [theme.breakpoints.up('md')]: {
            borderColor: palette.m3.sheet,
        },
    };
});

const AdultsOnlyChip = styled(Chip)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.error.main, 16),
        color: palette.error.main,
    };
});

const CapacityChip = styled(Chip)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: palette.action.hover,
        color: palette.text.secondary,
    };
});

const DescriptionText = styled(Typography, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ expanded }) => ({
    whiteSpace: 'pre-line',
    ...(!expanded ? {
        display: '-webkit-box',
        overflow: 'hidden',
        WebkitBoxOrient: 'vertical',
        WebkitLineClamp: 4,
    } : undefined),
}));

const ExpandChip = styled(Chip)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        alignSelf: 'flex-start',
        backgroundColor: mixColor(palette.primary.main, 14),
        color: palette.primary.main,
        height: 24,
        paddingLeft: theme.spacing(0.625),
        paddingRight: theme.spacing(0.625),
        '&:hover': {
            backgroundColor: mixColor(palette.primary.main, 22),
        },
    };
});
