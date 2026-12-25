// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { Theme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ProgrammeSession } from './programmeData';
import type { ScheduleListRowState } from '../components/ScheduleListContext';
import { AdultsOnlyStatusBadge, FavouriteStatusIcon, HiddenStatusIcon, TicketedStatusIcon,
    clampProgress, scheduleRowHoverVariants, scheduleRowStripeVariants, scheduleRowSurfaceVariants }
    from '../components/ScheduleRowPrimitives';
import { InteractiveSurface } from '../components/InteractiveSurface';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';
import { useScheduleListContext } from '../components/ScheduleListContext';

/**
 * Props accepted by `<ChronologicalProgramRow>`.
 */
interface ChronologicalProgramRowProps {
    eventSlug: string;
    session: ProgrammeSession;
}

/**
 * Chronological programme row matching `<ScheduleListRow>` surface, stripe, and progress tokens
 * while displaying stacked `tabular-nums` start/end times on the left.
 */
export function ChronologicalProgramRow(props: ChronologicalProgramRowProps) {
    const { eventSlug, session } = props;
    const listContext = useScheduleListContext();
    const segmented = listContext.variant === 'segmented';
    const rowState: ScheduleListRowState = session.state;
    const isSubdued = rowState === 'past';
    const highlighted = rowState === 'active';
    const clampedProgress = !isSubdued && typeof session.progress === 'number'
        ? clampProgress(session.progress)
        : undefined;

    return (
        <RowButton
            data-active={highlighted || undefined}
            href={getSchedulePath(eventSlug, `/events/${session.activityId}`)}
            isHidden={session.hidden}
            rowState={rowState}
            segmented={segmented}
            surface="none">
            <Box sx={{ minWidth: 0, width: '100%' }}>
                <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
                    <TimeColumn>
                        <TimeText
                            highlighted={highlighted}
                            isEnd={false}
                            isPast={rowState === 'past'}
                            variant="body2">
                            {session.startTime}
                        </TimeText>
                        <TimeText
                            highlighted={highlighted}
                            isEnd
                            isPast={rowState === 'past'}
                            variant="caption">
                            {session.endTime}
                        </TimeText>
                    </TimeColumn>

                    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                        <TitleText
                            highlighted={highlighted}
                            isPast={rowState === 'past'}
                            noWrap
                            variant="subtitle2">
                            {session.title}
                        </TitleText>
                        { !!session.locationLabel &&
                            <Typography color="textSecondary" noWrap variant="body2">
                                {session.locationLabel}
                            </Typography> }
                    </Box>

                    <Stack
                        direction="row"
                        spacing={0.75}
                        sx={{ alignItems: 'center', flexShrink: 0 }}>
                        { session.hidden && <HiddenStatusIcon state={rowState} /> }
                        { session.favourited && <FavouriteStatusIcon state={rowState} /> }
                        { session.adultsOnly && <AdultsOnlyStatusBadge state={rowState} /> }
                        { session.ticketed && <TicketedStatusIcon state={rowState} /> }
                        { !!session.ongoing &&
                            <Chip
                                color="secondary"
                                label="All-day"
                                size="small"
                                sx={rowState === 'past' ? { opacity: 0.55 } : undefined}
                                variant="tonal" /> }
                        <ChevronRightIcon fontSize="small" sx={{ color: 'text.disabled' }} />
                    </Stack>
                </Stack>

                { clampedProgress !== undefined &&
                    <RowProgress
                        color="primary"
                        value={clampedProgress}
                        variant="determinate" /> }
            </Box>
        </RowButton>
    );
}

interface RowSurfaceProps {
    isHidden: boolean;
    rowState: ScheduleListRowState;
    segmented?: boolean;
}

const isRowSurfaceProp = (prop: PropertyKey) =>
    prop !== 'isHidden' && prop !== 'rowState' && prop !== 'segmented';

const RowButton = styled(InteractiveSurface, {
    shouldForwardProp: isRowSurfaceProp,
})<RowSurfaceProps>(({ theme }: { theme: Theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        display: 'flex',
        padding: theme.spacing(1.25, 1.5),
        textAlign: 'left',
        textDecoration: 'none',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',
        '&:hover': {
            backgroundColor: palette.action.hover,
        },
        variants: [
            ...scheduleRowSurfaceVariants(theme),
            ...scheduleRowStripeVariants(theme),
            ...scheduleRowHoverVariants(theme),
        ],
    };
});

const TimeColumn = styled('div')(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    flexShrink: 0,
    fontVariantNumeric: 'tabular-nums',
    lineHeight: 1.2,
    minWidth: theme.spacing(5.5),
}));

const TimeText = styled(Typography, {
    shouldForwardProp: prop => prop !== 'highlighted' && prop !== 'isEnd' && prop !== 'isPast',
})<{ highlighted: boolean; isEnd: boolean; isPast: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: palette.text.primary,
        fontVariantNumeric: 'tabular-nums',
        fontWeight: 600,
        lineHeight: 1.25,
        variants: [
            {
                props: { isEnd: true },
                style: {
                    color: palette.text.secondary,
                    fontWeight: 400,
                },
            },
            {
                props: { highlighted: true, isEnd: false },
                style: {
                    color: palette.primary.main,
                },
            },
            {
                props: { isPast: true },
                style: {
                    color: palette.text.disabled,
                    textDecoration: 'line-through',
                },
            },
        ],
    };
});

const TitleText = styled(Typography, {
    shouldForwardProp: prop => prop !== 'highlighted' && prop !== 'isPast',
})<{ highlighted: boolean; isPast: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: palette.text.primary,
        lineHeight: 1.25,
        variants: [
            {
                props: { highlighted: true },
                style: {
                    color: palette.secondary.contrastText,
                    fontWeight: 600,
                },
            },
            {
                props: { isPast: true },
                style: {
                    color: palette.text.disabled,
                    textDecoration: 'line-through',
                },
            },
        ],
    };
});

const RowProgress = styled(LinearProgress)(({ theme }) => ({
    backgroundColor: mixColor((theme.vars || theme).palette.text.primary, 10),
    height: 2,
    marginTop: theme.spacing(0.75),
}));
