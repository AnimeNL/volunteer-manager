// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { SvgIconProps } from '@mui/material/SvgIcon';
import type { SxProps, Theme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import LinearProgress, { linearProgressClasses } from '@mui/material/LinearProgress';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Stack from '@mui/material/Stack';
import StarIcon from '@mui/icons-material/Star';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { styled } from '@mui/material/styles';

import { cardHoverSurface, kReducedMotionNone, mixColor, mutedRowSurface,
    omitProps } from '../lib/scheduleStyles';

import { type ScheduleRowAccent, kSegmentedRowBorderRadiusPx } from '../Constants';

export type { ScheduleRowAccent };

/** Visual state shared across schedule list rows and expandable rows. */
export type ScheduleListRowState = 'active' | 'default' | 'muted' | 'past';

/**
 * Supported colour roles for `<ScheduleRowProgress>`.
 */
export type ScheduleRowProgressColor = 'error' | 'primary' | 'success' | 'warning';

/**
 * Clamps a progress percentage to `[0, 100]`.
 */
export function clampProgress(value: number): number {
    return Math.min(100, Math.max(0, value));
}

const ScheduleRowProgress = styled(LinearProgress, {
    shouldForwardProp: omitProps('hasAccent'),
})<{ hasAccent?: boolean }>(({ theme }) => ({
    backgroundColor: mixColor((theme.vars || theme).palette.text.primary, 10),
    height: 2,
    marginTop: theme.spacing(0.75),
    variants: [
        {
            props: { hasAccent: true },
            style: {
                [`& .${linearProgressClasses.bar}`]: { backgroundColor: 'var(--row-accent-icon)' },
            },
        },
    ],
}));

type StatusIconTone = 'disabled' | 'primary' | 'secondary' | 'success' | 'warning';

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
    shouldForwardProp: omitProps('muted', 'subtle', 'tone'),
})<{ muted?: boolean; subtle?: boolean; tone: StatusIconTone }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const toneStyles: Record<StatusIconTone, { color: string; opacity?: number }> = {
        disabled: { color: palette.text.disabled },
        primary: { color: palette.primary.main },
        secondary: { color: palette.text.secondary },
        success: { color: palette.success.main },
        warning: { color: palette.warning.main, opacity: 0.92 },
    };

    return {
        alignItems: 'center',
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: theme.typography.caption.fontSize,
        lineHeight: theme.typography.caption.lineHeight,
        variants: [
            ...(Object.entries(toneStyles) as
                [ StatusIconTone, { color: string; opacity?: number } ][])
                .map(([ tone, style ]) => ({ props: { tone }, style })),
            { props: { subtle: true }, style: { opacity: 0.85 } },
            { props: { muted: true }, style: { opacity: 0.55 } },
        ],
    };
});

interface RowStatusIconProps {
    state?: ScheduleListRowState;
}

/** Warning icon indicating an activity is hidden from public visitors. */
export const HiddenStatusIcon = ({ state = 'default' }: RowStatusIconProps) => (
    <StatusIcon icon={ <VisibilityOffOutlinedIcon fontSize="inherit" /> }
                muted={state === 'past'} title="Hidden from visitors" tone="warning" />
);

/** Warning icon indicating access to a resource is limited. */
export const LimitedStatusIcon = (props: { fontSize?: SvgIconProps['fontSize']; mx?: number }) => (
    <StatusIcon icon={ <LockOutlinedIcon fontSize={props.fontSize ?? 'inherit'} /> }
                mx={props.mx} title="Access is limited" tone="warning" />
);

/** Star icon indicating an activity is in the volunteer’s favourites. */
export const FavouriteStatusIcon = ({ state = 'default' }: RowStatusIconProps) => (
    <StatusIcon icon={ <StarIcon fontSize="inherit" /> } title="Favourited event"
                tone={state === 'past' ? 'disabled' : 'primary'} />
);

/** Ticket icon indicating an activity requires a ticket. */
export const TicketedStatusIcon = ({ state = 'default' }: RowStatusIconProps) => (
    <StatusIcon icon={ <ConfirmationNumberOutlinedIcon fontSize="inherit" /> }
                subtle={state === 'default'} title="Ticketed event"
                tone={state === 'active'
                    ? 'primary'
                    : (state === 'past' ? 'disabled' : 'secondary')} />
);

/** Compact tonal badge indicating an activity is restricted to adults (18+). */
export const AdultsOnlyStatusBadge = ({ state = 'default' }: RowStatusIconProps) => (
    <Tooltip title="Adults only (18+)">
        <Chip color="error" label="18+" size="small"
              sx={state === 'past' ? { opacity: 0.55 } : undefined} variant="tonal" />
    </Tooltip>
);

interface ScheduleRowContentProps {
    badge?: React.ReactNode;
    endAdornment?: React.ReactNode;
    hasAccent?: boolean;
    highlighted: boolean;
    leading?: React.ReactNode;
    progress?: number;
    progressColor?: ScheduleRowProgressColor;
    state: ScheduleListRowState;
    subtitle?: React.ReactNode;
    title: React.ReactNode;
    trailing?: React.ReactNode;
    trailingAdornment?: React.ReactNode;
}

/**
 * Shared single-line header layout, status indicators, trailing metadata, and progress bar reused
 * by both `<ScheduleListRow>` and `<ExpandableScheduleRow>`.
 */
export function ScheduleRowContent(props: ScheduleRowContentProps) {
    const {
        badge, endAdornment, hasAccent = false, highlighted, leading, progress,
        progressColor = 'primary', state, subtitle, title, trailing, trailingAdornment,
    } = props;

    const isMuted = state === 'muted';
    const isPast = state === 'past';
    const isSubdued = isMuted || isPast;
    const clampedProgress = !isSubdued && typeof progress === 'number'
        ? clampProgress(progress)
        : undefined;

    return (
        <Box sx={{ minWidth: 0, width: '100%' }}>
            <Stack direction="row" spacing={1.5}
                   sx={{ alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
                { !!leading &&
                    <Box sx={{ alignItems: 'center', display: 'inline-flex', flexShrink: 0 }}>
                        {leading}
                    </Box> }
                <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                    <Stack direction="row" spacing={0.75}
                           sx={{ alignItems: 'center', minWidth: 0 }}>
                        <RowTitle
                            hasAccent={!isSubdued && hasAccent}
                            hasSubtitle={!!subtitle}
                            highlighted={!isSubdued && highlighted}
                            isMuted={isMuted}
                            isPast={isPast}
                            noWrap
                            variant={subtitle ? 'subtitle2' : 'body2'}>
                            {title}
                        </RowTitle>
                        {badge}
                    </Stack>
                    { !!subtitle &&
                        <Typography color="textSecondary" noWrap variant="body2">
                            {subtitle}
                        </Typography> }
                </Box>
                { (!!trailingAdornment || !!trailing || !!endAdornment) &&
                    <Stack direction="row" spacing={0.75}
                           sx={{ alignItems: 'center', flexShrink: 0 }}>
                        {trailingAdornment}
                        { !!trailing &&
                            <RowTrailing
                                hasAccent={!isSubdued && hasAccent}
                                highlighted={!isSubdued && highlighted}
                                isMuted={isMuted}
                                isPast={isPast}
                                variant="caption">
                                {trailing}
                            </RowTrailing> }
                        {endAdornment}
                    </Stack> }
            </Stack>
            { clampedProgress !== undefined &&
                <ScheduleRowProgress
                    color={progressColor}
                    hasAccent={!isSubdued && hasAccent}
                    value={clampedProgress}
                    variant="determinate" /> }
        </Box>
    );
}

const isSubduedRow = (rowState: ScheduleListRowState) =>
    rowState === 'muted' || rowState === 'past';

/** Shared base surface variants for segmented, active, muted, and past schedule rows. */
export function scheduleRowSurfaceVariants(theme: Theme) {
    const palette = (theme.vars || theme).palette;

    return [
        {
            props: { segmented: true },
            style: { borderRadius: kSegmentedRowBorderRadiusPx, overflow: 'hidden' },
        },
        {
            props: { rowState: 'default' as ScheduleListRowState, segmented: true },
            style: { backgroundColor: palette.background.paper },
        },
        {
            props: { rowState: 'active' as ScheduleListRowState },
            style: {
                backgroundColor: mixColor(palette.secondary.main, 65, palette.background.paper),
            },
        },
        {
            props: (props: { rowState: ScheduleListRowState }) => isSubduedRow(props.rowState),
            style: { backgroundColor: mutedRowSurface(theme) },
        },
    ];
}

function stripeStyle(theme: Theme, lightPct: number, darkPct: number) {
    const palette = (theme.vars || theme).palette;
    const hatch = (color: string) =>
        `repeating-linear-gradient(-45deg, ${color}, ${color} 4px, ` +
        'transparent 4px, transparent 12px)';

    return {
        backgroundImage: hatch(mixColor(palette.text.primary, lightPct)),
        ...theme.applyStyles('dark', {
            backgroundImage: hatch(mixColor(palette.common.black, darkPct)),
        }),
    };
}

/** Shared debossed hatch stripe variants for hidden schedule rows. */
export function scheduleRowStripeVariants(theme: Theme) {
    return [
        { props: { isHidden: true }, style: stripeStyle(theme, 3.2, 7.5) },
        {
            props: (props: { isHidden?: boolean; rowState: ScheduleListRowState }) =>
                !!props.isHidden && isSubduedRow(props.rowState),
            style: stripeStyle(theme, 2, 4.5),
        },
    ];
}

/** Shared hover surface variants for interactive schedule rows. */
export function scheduleRowHoverVariants(theme: Theme, whenCollapsed = false) {
    const palette = (theme.vars || theme).palette;
    const guard = whenCollapsed ? { expanded: false } : {};

    return [
        {
            props: { ...guard, rowState: 'default' as ScheduleListRowState, segmented: true },
            style: { '&:hover': { backgroundColor: cardHoverSurface(theme) } },
        },
        {
            props: { ...guard, rowState: 'active' as ScheduleListRowState },
            style: {
                '&:hover': {
                    backgroundColor: mixColor(palette.secondary.main, 80, palette.background.paper),
                },
            },
        },
        {
            props: (props: { expanded?: boolean; rowState: ScheduleListRowState }) =>
                (!whenCollapsed || !props.expanded) && isSubduedRow(props.rowState),
            style: {
                '&:hover': { backgroundColor: mixColor(palette.text.primary, 8, palette.m3.sheet) },
            },
        },
    ];
}

const RowTitle = styled(Typography, {
    shouldForwardProp: omitProps('hasAccent', 'hasSubtitle', 'highlighted', 'isMuted', 'isPast'),
})<{
    hasAccent: boolean;
    hasSubtitle: boolean;
    highlighted: boolean;
    isMuted: boolean;
    isPast: boolean;
}>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: palette.text.primary,
        variants: [
            { props: { hasSubtitle: true }, style: { lineHeight: 1.25 } },
            {
                props: { highlighted: true },
                style: { color: palette.secondary.contrastText, fontWeight: 600 },
            },
            { props: { isMuted: true }, style: { color: palette.text.secondary } },
            {
                props: { isPast: true },
                style: { color: palette.text.disabled, textDecoration: 'line-through' },
            },
            { props: { hasAccent: true }, style: { color: 'var(--row-accent-text)' } },
        ],
    };
});

const RowTrailing = styled(Typography, {
    shouldForwardProp: omitProps('hasAccent', 'highlighted', 'isMuted', 'isPast'),
})<{
    hasAccent: boolean;
    highlighted: boolean;
    isMuted: boolean;
    isPast: boolean;
}>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: palette.text.secondary,
        whiteSpace: 'nowrap',
        variants: [
            {
                props: { highlighted: true },
                style: { color: palette.primary.main, fontWeight: 600 },
            },
            { props: { isMuted: true }, style: { color: palette.text.disabled } },
            {
                props: { isPast: true },
                style: { color: palette.text.disabled, textDecoration: 'line-through' },
            },
            {
                props: { hasAccent: true },
                style: { color: 'var(--row-accent-text)', opacity: 0.85 },
            },
            {
                props: { hasAccent: true, highlighted: true },
                style: { color: 'var(--row-accent-text)', fontWeight: 600, opacity: 1 },
            },
        ],
    };
});

interface ExpandChevronProps {
    expanded: boolean;
    fontSize?: SvgIconProps['fontSize'];
    hasAccent?: boolean;
    highlighted?: boolean;
    isActive?: boolean;
    isPast?: boolean;
    sx?: SxProps<Theme>;
}

/**
 * Rotating chevron indicator shared by expandable schedule rows and collapsible overview cards.
 * Animates the transform on an HTML wrapper so compositing avoids repainting the SVG layer.
 */
export function ExpandChevron(props: ExpandChevronProps) {
    const { expanded, fontSize = 'small', hasAccent, highlighted, isActive, isPast, sx } = props;

    return (
        <ExpandChevronWrapper
            aria-hidden="true"
            expanded={expanded}
            hasAccent={!isPast && hasAccent}
            highlighted={highlighted}
            isActive={isActive}
            isPast={isPast}
            sx={sx}>
            <KeyboardArrowDownIcon fontSize={fontSize} />
        </ExpandChevronWrapper>
    );
}

const ExpandChevronWrapper = styled('span', {
    shouldForwardProp: omitProps('expanded', 'hasAccent', 'highlighted', 'isActive', 'isPast'),
})<{
    expanded: boolean;
    hasAccent?: boolean;
    highlighted?: boolean;
    isActive?: boolean;
    isPast?: boolean;
}>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        color: palette.text.secondary,
        display: 'inline-flex',
        flexShrink: 0,
        justifyContent: 'center',
        transform: 'rotate(0deg)',
        transition: theme.transitions.create([ 'color', 'transform' ], {
            duration: theme.transitions.duration.short,
        }),
        ...kReducedMotionNone,
        variants: [
            { props: { isActive: true }, style: { color: palette.primary.main } },
            { props: { expanded: true }, style: { transform: 'rotate(180deg)' } },
            {
                props: { expanded: true, highlighted: true },
                style: { color: palette.secondary.contrastText },
            },
            { props: { isPast: true }, style: { color: palette.text.disabled } },
            {
                props: { hasAccent: true },
                style: { color: 'var(--row-accent-text)', opacity: 0.85 },
            },
        ],
    };
});
