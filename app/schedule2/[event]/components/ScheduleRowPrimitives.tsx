// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { Theme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import StarIcon from '@mui/icons-material/Star';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { styled } from '@mui/material/styles';

import type { ScheduleListRowState } from './ScheduleListContext';
import { cardHoverSurface, mixColor, mutedRowSurface } from '../lib/scheduleStyles';

import { kSegmentedRowBorderRadiusPx } from '../Constants';

/**
 * Supported colour roles for `<ScheduleRowProgress>`.
 */
export type ScheduleRowProgressColor = 'error' | 'primary' | 'success' | 'warning';

/**
 * Supported semantic tone roles for `<StatusIcon>`.
 */
export type StatusIconTone = 'disabled' | 'primary' | 'secondary' | 'warning';

/**
 * Clamps a progress percentage to `[0, 100]`.
 */
export function clampProgress(value: number): number {
    return Math.min(100, Math.max(0, value));
}

/**
 * Hairline progress track displayed beneath active or bounded schedule rows.
 */
const ScheduleRowProgress = styled(LinearProgress)(({ theme }) => ({
    backgroundColor: mixColor((theme.vars || theme).palette.text.primary, 10),
    height: 2,
    marginTop: theme.spacing(0.75),
}));

/**
 * Props accepted by the `<StatusIcon>` primitive.
 */
interface StatusIconProps {
    icon: React.ReactNode;
    muted?: boolean;
    mx?: number;
    subtle?: boolean;
    title: string;
    tone: StatusIconTone;
}

/**
 * Compact tooltipped status icon shared by schedule row indicators and `<RestrictedBadge>`.
 */
export function StatusIcon(props: StatusIconProps) {
    const { icon, muted = false, mx, subtle = false, title, tone } = props;

    return (
        <Tooltip title={title}>
            <StatusIconBox
                aria-label={title}
                muted={muted}
                role="img"
                subtle={subtle}
                sx={mx !== undefined ? { mx } : undefined}
                tone={tone}>
                {icon}
            </StatusIconBox>
        </Tooltip>
    );
}

const StatusIconBox = styled('span', {
    shouldForwardProp: prop => prop !== 'muted' && prop !== 'subtle' && prop !== 'tone',
})<{ muted?: boolean; subtle?: boolean; tone: StatusIconTone }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: theme.typography.caption.fontSize,
        lineHeight: theme.typography.caption.lineHeight,
        variants: [
            {
                props: { tone: 'disabled' },
                style: { color: palette.text.disabled },
            },
            {
                props: { tone: 'primary' },
                style: { color: palette.primary.main },
            },
            {
                props: { tone: 'secondary' },
                style: { color: palette.text.secondary },
            },
            {
                props: { tone: 'warning' },
                style: { color: palette.warning.main, opacity: 0.92 },
            },
            {
                props: { subtle: true },
                style: { opacity: 0.85 },
            },
            {
                props: { muted: true },
                style: { opacity: 0.55 },
            },
        ],
    };
});

/**
 * Props accepted by the shared `<ScheduleRowContent>` layout helper.
 */
interface ScheduleRowContentProps {
    badge?: React.ReactNode;
    endAdornment?: React.ReactNode;
    favourite?: boolean;
    hidden?: boolean;
    highlighted: boolean;
    leading?: React.ReactNode;
    progress?: number;
    progressColor?: ScheduleRowProgressColor;
    state: ScheduleListRowState;
    subtitle?: React.ReactNode;
    ticketed?: boolean;
    title: React.ReactNode;
    trailing?: React.ReactNode;
}

/**
 * Shared single-line header layout, status indicators, trailing metadata, and progress bar reused
 * by both `<ScheduleListRow>` and `<ExpandableScheduleRow>`.
 */
export function ScheduleRowContent(props: ScheduleRowContentProps) {
    const {
        badge,
        endAdornment,
        favourite = false,
        hidden = false,
        highlighted,
        leading,
        progress,
        progressColor = 'primary',
        state,
        subtitle,
        ticketed = false,
        title,
        trailing,
    } = props;

    const isPast = state === 'past';
    const clampedProgress =
        !isPast && typeof progress === 'number'
            ? clampProgress(progress)
            : undefined;

    const ticketedTone: StatusIconTone = state === 'active'
        ? 'primary'
        : (isPast ? 'disabled' : 'secondary');

    return (
        <RowContentRoot>
            <RowHeaderStack direction="row" spacing={1.5}>
                { !!leading &&
                    <RowLeading>{leading}</RowLeading> }
                <RowBodyColumn>
                    <RowTitleStack direction="row" spacing={0.75}>
                        <RowTitle
                            hasSubtitle={!!subtitle}
                            highlighted={!isPast && highlighted}
                            isPast={isPast}
                            noWrap
                            variant={subtitle ? 'subtitle2' : 'body2'}>
                            {title}
                        </RowTitle>
                        {badge}
                        { hidden &&
                            <StatusIcon
                                icon={ <VisibilityOffOutlinedIcon fontSize="inherit" /> }
                                muted={isPast}
                                title="Hidden from visitors"
                                tone="warning" /> }
                    </RowTitleStack>
                    { !!subtitle &&
                        <RowSubtitle color="textSecondary" noWrap variant="body2">
                            {subtitle}
                        </RowSubtitle> }
                </RowBodyColumn>
                { (favourite || ticketed || !!trailing || !!endAdornment) &&
                    <RowTrailingStack direction="row" spacing={0.75}>
                        { favourite &&
                            <StatusIcon
                                icon={ <StarIcon fontSize="inherit" /> }
                                title="Favourited event"
                                tone={isPast ? 'disabled' : 'primary'} /> }
                        { ticketed &&
                            <StatusIcon
                                icon={ <ConfirmationNumberOutlinedIcon fontSize="inherit" /> }
                                subtle={state === 'default'}
                                title="Ticketed event"
                                tone={ticketedTone} /> }
                        { !!trailing &&
                            <RowTrailing
                                highlighted={!isPast && highlighted}
                                isPast={isPast}
                                variant="caption">
                                {trailing}
                            </RowTrailing> }
                        {endAdornment}
                    </RowTrailingStack> }
            </RowHeaderStack>
            { clampedProgress !== undefined &&
                <ScheduleRowProgress
                    color={progressColor}
                    value={clampedProgress}
                    variant="determinate" /> }
        </RowContentRoot>
    );
}

/**
 * Shared base surface variants for segmented, active, and past schedule rows.
 */
export function scheduleRowSurfaceVariants(theme: Theme) {
    const palette = (theme.vars || theme).palette;

    return [
        {
            props: { segmented: true },
            style: {
                borderRadius: kSegmentedRowBorderRadiusPx,
                overflow: 'hidden',
            },
        },
        {
            props: { rowState: 'default' as ScheduleListRowState, segmented: true },
            style: {
                backgroundColor: palette.background.paper,
            },
        },
        {
            props: { rowState: 'active' as ScheduleListRowState },
            style: {
                backgroundColor: mixColor(palette.secondary.main, 65, palette.background.paper),
            },
        },
        {
            props: { rowState: 'past' as ScheduleListRowState },
            style: {
                backgroundColor: mutedRowSurface(theme),
            },
        },
    ];
}

/**
 * Shared hover surface variants for segmented, active, and past interactive schedule rows.
 */
export function scheduleRowHoverVariants(theme: Theme, whenCollapsed = false) {
    const palette = (theme.vars || theme).palette;
    const guard = whenCollapsed ? { expanded: false } : {};

    return [
        {
            props: { ...guard, rowState: 'default' as ScheduleListRowState, segmented: true },
            style: {
                '&:hover': {
                    backgroundColor: cardHoverSurface(theme),
                },
            },
        },
        {
            props: { ...guard, rowState: 'active' as ScheduleListRowState },
            style: {
                '&:hover': {
                    backgroundColor:
                        mixColor(palette.secondary.main, 80, palette.background.paper),
                },
            },
        },
        {
            props: { ...guard, rowState: 'past' as ScheduleListRowState },
            style: {
                '&:hover': {
                    backgroundColor: mixColor(palette.text.primary, 8, palette.m3.sheet),
                },
            },
        },
    ];
}

const RowContentRoot = styled(Box)({
    minWidth: 0,
    width: '100%',
});

const RowHeaderStack = styled(Stack)({
    alignItems: 'center',
    justifyContent: 'space-between',
    minWidth: 0,
});

const RowLeading = styled(Box)({
    alignItems: 'center',
    display: 'inline-flex',
    flexShrink: 0,
});

const RowBodyColumn = styled(Box)({
    flex: '1 1 auto',
    minWidth: 0,
});

const RowTitleStack = styled(Stack)({
    alignItems: 'center',
    minWidth: 0,
});

const RowTrailingStack = styled(Stack)({
    alignItems: 'center',
    flexShrink: 0,
});

const RowTitle = styled(Typography, {
    shouldForwardProp: prop =>
        prop !== 'hasSubtitle' && prop !== 'highlighted' && prop !== 'isPast',
})<{ hasSubtitle: boolean; highlighted: boolean; isPast: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: palette.text.primary,
        lineHeight: 1.35,
        variants: [
            {
                props: { hasSubtitle: true },
                style: { lineHeight: 1.25 },
            },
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

const RowSubtitle = styled(Typography)({
    lineHeight: 1.35,
});

const RowTrailing = styled(Typography, {
    shouldForwardProp: prop => prop !== 'highlighted' && prop !== 'isPast',
})<{ highlighted: boolean; isPast: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: palette.text.secondary,
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1.35,
        whiteSpace: 'nowrap',
        variants: [
            {
                props: { highlighted: true },
                style: {
                    color: palette.primary.main,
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
