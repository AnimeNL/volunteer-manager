// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import type { Theme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import Stack from '@mui/material/Stack';
import StarIcon from '@mui/icons-material/Star';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { styled } from '@mui/material/styles';

import type { ScheduleListRowState } from './ScheduleListContext';
import { RestrictedBadge } from './RestrictedBadge';
import { ScheduleRowProgress, clampProgress,
    useScheduleListVariant } from './ScheduleListContext';
import { cardHoverSurface, mixColor, mutedRowSurface } from '../lib/scheduleStyles';
import { useActivityRippleKey } from './InteractiveSurface';

import { kSegmentedRowBorderRadiusPx } from '../Constants';

/**
 * Supported colour roles for `<ScheduleRowProgress>`.
 */
export type ScheduleRowProgressColor = 'error' | 'primary' | 'success' | 'warning';

/**
 * Props accepted by the <ScheduleListRow> component.
 */
interface ScheduleListRowProps {
    /**
     * Optional inline badge rendered immediately after the title without being clipped on narrow
     * viewports (e.g. a multi-ticket count pill).
     */
    badge?: React.ReactNode;

    /**
     * Whether to display a trailing navigation chevron beside the right-aligned metadata.
     */
    chevron?: boolean;

    /**
     * Whether the item has been favourited by the volunteer, displaying a star icon beside the
     * trailing metadata.
     */
    favourite?: boolean;

    /**
     * Whether the item is hidden from visitors, displaying a slashed-eye indicator.
     */
    hidden?: boolean;

    /**
     * Optional destination URL making the row an interactive Next.js link.
     */
    href?: string;

    /**
     * Optional leading adornment rendered before the title (e.g. a volunteer avatar or team dot).
     */
    leading?: React.ReactNode;

    /**
     * Optional completion percentage (`0` to `100`) rendered as a subtle 2px progress track
     * beneath non-past rows.
     */
    progress?: number;

    /**
     * Colour role for `<LinearProgress>` when `progress` is set. Defaults to `'primary'`.
     */
    progressColor?: ScheduleRowProgressColor;

    /**
     * Visual state of the row: `'default'`, `'active'` (live), or `'past'` (finished).
     */
    state?: ScheduleListRowState;

    /**
     * Optional muted second line rendered beneath the title (e.g. locations summary on Areas).
     */
    subtitle?: React.ReactNode;

    /**
     * Whether the item represents a ticketed event, displaying a ticket icon beside the trailing
     * metadata.
     */
    ticketed?: boolean;

    /**
     * Primary single-line label for the row.
     */
    title: React.ReactNode;

    /**
     * Optional compact right-aligned metadata (e.g. tabular time range or location count).
     */
    trailing?: React.ReactNode;
}

/**
 * Compact tooltipped status icon rendered beside a schedule row's trailing metadata.
 */
function RowStatusIcon(props: {
    color: string;
    icon: React.ReactNode;
    opacity?: number;
    title: string;
}) {
    return (
        <Tooltip title={props.title}>
            <Box
                component="span"
                aria-label={props.title}
                role="img"
                sx={{
                    alignItems: 'center',
                    color: props.color,
                    display: 'inline-flex',
                    flexShrink: 0,
                    opacity: props.opacity,
                    typography: 'caption',
                }}>
                {props.icon}
            </Box>
        </Tooltip>
    );
}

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

    const ticketedColor = state === 'active'
        ? 'primary.main'
        : (isPast ? 'text.disabled' : 'text.secondary');

    const titleColor = !isPast && highlighted
        ? 'secondary.contrastText'
        : (isPast ? 'text.disabled' : 'text.primary');

    const trailingColor = isPast
        ? 'textDisabled'
        : (highlighted ? 'primary' : 'textSecondary');

    return (
        <Box sx={{ minWidth: 0, width: '100%' }}>
            <Stack direction="row" spacing={1.5} sx={{
                alignItems: 'center',
                justifyContent: 'space-between',
                minWidth: 0,
            }}>
                { !!leading &&
                    <Box sx={{ alignItems: 'center', display: 'inline-flex', flexShrink: 0 }}>
                        {leading}
                    </Box> }
                <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                    <Stack
                        direction="row"
                        spacing={0.75}
                        sx={{ alignItems: 'center', minWidth: 0 }}>
                        <Typography
                            noWrap
                            sx={{
                                color: titleColor,
                                fontWeight: !isPast && highlighted ? 600 : undefined,
                                lineHeight: subtitle ? 1.25 : 1.35,
                                textDecoration: isPast ? 'line-through' : undefined,
                            }}
                            variant={subtitle ? 'subtitle2' : 'body2'}>
                            {title}
                        </Typography>
                        {badge}
                        { hidden &&
                            <RestrictedBadge
                                icon={ <VisibilityOffOutlinedIcon fontSize="inherit" /> }
                                muted={isPast}
                                title="Hidden from visitors" /> }
                    </Stack>
                    { !!subtitle &&
                        <Typography variant="body2" color="textSecondary" noWrap
                                    sx={{ lineHeight: 1.35 }}>
                            {subtitle}
                        </Typography> }
                </Box>
                { (favourite || ticketed || !!trailing || !!endAdornment) &&
                    <Stack
                        direction="row"
                        spacing={0.75}
                        sx={{ alignItems: 'center', flexShrink: 0 }}>
                        { favourite &&
                            <RowStatusIcon
                                color={isPast ? 'text.disabled' : 'primary.main'}
                                icon={ <StarIcon fontSize="inherit" /> }
                                title="Favourited event" /> }
                        { ticketed &&
                            <RowStatusIcon
                                color={ticketedColor}
                                icon={ <ConfirmationNumberOutlinedIcon fontSize="inherit" /> }
                                opacity={state === 'default' ? 0.85 : undefined}
                                title="Ticketed event" /> }
                        { !!trailing &&
                            <Typography
                                color={trailingColor}
                                sx={{
                                    fontVariantNumeric: 'tabular-nums',
                                    fontWeight: !isPast && highlighted ? 600 : undefined,
                                    lineHeight: 1.35,
                                    textDecoration: isPast ? 'line-through' : undefined,
                                    whiteSpace: 'nowrap',
                                }}
                                variant="caption">
                                {trailing}
                            </Typography> }
                        {endAdornment}
                    </Stack> }
            </Stack>
            { clampedProgress !== undefined &&
                <ScheduleRowProgress
                    color={progressColor}
                    value={clampedProgress}
                    variant="determinate" /> }
        </Box>
    );
}

/**
 * Dense, reusable schedule row supporting active live highlights with hairline progress tracks,
 * finished strikethrough states, hidden-item indicators, and optional link navigation.
 */
export function ScheduleListRow(props: ScheduleListRowProps) {
    const {
        badge,
        chevron = false,
        favourite = false,
        hidden = false,
        href,
        leading,
        progress,
        progressColor = 'primary',
        state = 'default',
        subtitle,
        ticketed = false,
        title,
        trailing,
    } = props;

    const rippleKey = useActivityRippleKey();
    const segmented = useScheduleListVariant() === 'segmented';

    const inner = (
        <ScheduleRowContent
            badge={badge}
            endAdornment={chevron
                ? <ChevronRightIcon fontSize="small" sx={{ color: 'text.disabled' }} />
                : undefined}
            favourite={favourite}
            hidden={hidden}
            highlighted={state === 'active'}
            leading={leading}
            progress={progress}
            progressColor={progressColor}
            state={state}
            subtitle={subtitle}
            ticketed={ticketed}
            title={title}
            trailing={trailing} />
    );

    const surfaceProps = {
        'data-active': state === 'active' || undefined,
        hasSubtitle: !!subtitle,
        isHidden: hidden,
        rowState: state,
        segmented,
    };

    if (href) {
        return (
            <RowButton {...surfaceProps} key={rippleKey} component={Link} href={href}>
                {inner}
            </RowButton>
        );
    }

    return (
        <RowStatic {...surfaceProps}>
            {inner}
        </RowStatic>
    );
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

/**
 * Styling props forwarded to `<RowButton>` and `<RowStatic>`.
 */
interface RowSurfaceProps {
    hasSubtitle: boolean;
    isHidden: boolean;
    rowState: ScheduleListRowState;
    segmented?: boolean;
}

/**
 * Filter preventing internal row styling props from reaching the underlying DOM element.
 */
const isRowSurfaceProp = (prop: PropertyKey) =>
    prop !== 'hasSubtitle' && prop !== 'isHidden' && prop !== 'rowState' && prop !== 'segmented';

/**
 * Builds a subtle 45-degree repeating hatch background image using the given CSS colour expression.
 */
function debossedHatch(color: string): string {
    return (
        `repeating-linear-gradient(-45deg, ${color}, ${color} 4px, ` +
        'transparent 4px, transparent 12px)'
    );
}

/**
 * Shared row surface styling for both interactive (`<RowButton>`) and static (`<RowStatic>`) rows.
 */
function rowSurfaceStyles(theme: Theme) {
    const palette = (theme.vars || theme).palette;

    const lightStripe = mixColor(palette.text.primary, 3.2);
    const darkStripe = mixColor(palette.common.black, 7.5);
    const lightPastStripe = mixColor(palette.text.primary, 2);
    const darkPastStripe = mixColor(palette.common.black, 4.5);

    return {
        display: 'flex',
        padding: theme.spacing(1.125, 1.5),
        textAlign: 'left' as const,
        textDecoration: 'none',
        width: '100%',
        variants: [
            {
                props: { hasSubtitle: true },
                style: {
                    padding: theme.spacing(1.25, 1.5),
                },
            },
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
            {
                props: { isHidden: true },
                style: {
                    backgroundImage: debossedHatch(lightStripe),
                    ...theme.applyStyles('dark', {
                        backgroundImage: debossedHatch(darkStripe),
                    }),
                },
            },
            {
                props: { isHidden: true, rowState: 'past' as ScheduleListRowState },
                style: {
                    backgroundImage: debossedHatch(lightPastStripe),
                    ...theme.applyStyles('dark', {
                        backgroundImage: debossedHatch(darkPastStripe),
                    }),
                },
            },
        ],
    };
}

/**
 * Interactive row button rendered when `href` is provided.
 */
const RowButton = styled(ButtonBase, {
    shouldForwardProp: isRowSurfaceProp,
})<RowSurfaceProps>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const baseSurface = rowSurfaceStyles(theme);

    return {
        ...baseSurface,
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),

        '&:hover': {
            backgroundColor: palette.action.hover,
        },

        variants: [
            ...baseSurface.variants,
            ...scheduleRowHoverVariants(theme),
        ],
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<RowSurfaceProps>>;

/**
 * Non-interactive row container matching `<RowButton>` geometry and state surface.
 */
const RowStatic = styled(Box, {
    shouldForwardProp: isRowSurfaceProp,
})<RowSurfaceProps>(({ theme }) => rowSurfaceStyles(theme));
