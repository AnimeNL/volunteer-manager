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

import type { ScheduleListRowState } from './ScheduleListContext';
import { cardHoverSurface, mixColor, mutedRowSurface } from '../lib/scheduleStyles';

import { kSegmentedRowBorderRadiusPx } from '../Constants';

/**
 * Supported M3 analogous tile accent roles for tinted schedule rows.
 */
export type ScheduleRowAccent = 'tileAccentC' | 'tileAccentD' | 'tileAccentE' | 'tileAccentF';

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

/**
 * Hairline progress track displayed beneath active or bounded schedule rows.
 */
const ScheduleRowProgress = styled(LinearProgress, {
    shouldForwardProp: prop => prop !== 'accent',
})<{ accent?: ScheduleRowAccent }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: mixColor(palette.text.primary, 10),
        height: 2,
        marginTop: theme.spacing(0.75),
        variants: [
            ...(Object.keys({
                tileAccentC: true,
                tileAccentD: true,
                tileAccentE: true,
                tileAccentF: true,
            }) as ScheduleRowAccent[]).map(accent => ({
                props: { accent },
                style: {
                    [`& .${linearProgressClasses.bar}`]: {
                        backgroundColor: palette.m3[accent].icon,
                    },
                },
            })),
        ],
    };
});

/**
 * Colour tone for `<StatusIcon>`.
 */
type StatusIconTone = 'disabled' | 'primary' | 'secondary' | 'success' | 'warning';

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
                props: { tone: 'success' },
                style: { color: palette.success.main },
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
 * Props accepted by row-level event status icon helpers.
 */
interface RowStatusIconProps {
    state?: ScheduleListRowState;
}

/**
 * Warning icon indicating an activity is hidden from public visitors.
 */
export function HiddenStatusIcon({ state = 'default' }: RowStatusIconProps) {
    return (
        <StatusIcon
            icon={ <VisibilityOffOutlinedIcon fontSize="inherit" /> }
            muted={state === 'past'}
            title="Hidden from visitors"
            tone="warning" />
    );
}

/**
 * Warning icon indicating access to a resource is limited.
 */
export function LimitedStatusIcon(props: { fontSize?: SvgIconProps['fontSize']; mx?: number }) {
    return (
        <StatusIcon
            icon={ <LockOutlinedIcon fontSize={props.fontSize ?? 'inherit'} /> }
            mx={props.mx}
            title="Access is limited"
            tone="warning" />
    );
}

/**
 * Star icon indicating an activity is in the volunteer's favourites.
 */
export function FavouriteStatusIcon({ state = 'default' }: RowStatusIconProps) {
    return (
        <StatusIcon
            icon={ <StarIcon fontSize="inherit" /> }
            title="Favourited event"
            tone={state === 'past' ? 'disabled' : 'primary'} />
    );
}

/**
 * Ticket icon indicating an activity requires a ticket.
 */
export function TicketedStatusIcon({ state = 'default' }: RowStatusIconProps) {
    const tone: StatusIconTone = state === 'active'
        ? 'primary'
        : (state === 'past' ? 'disabled' : 'secondary');

    return (
        <StatusIcon
            icon={ <ConfirmationNumberOutlinedIcon fontSize="inherit" /> }
            subtle={state === 'default'}
            title="Ticketed event"
            tone={tone} />
    );
}

/**
 * Compact tonal badge indicating an activity is restricted to adults (18+).
 */
export function AdultsOnlyStatusBadge({ state = 'default' }: RowStatusIconProps) {
    return (
        <Tooltip title="Adults only (18+)">
            <Chip
                color="error"
                label="18+"
                size="small"
                sx={state === 'past' ? { opacity: 0.55 } : undefined}
                variant="tonal" />
        </Tooltip>
    );
}

/**
 * Props accepted by the shared `<ScheduleRowContent>` layout helper.
 */
interface ScheduleRowContentProps {
    accent?: ScheduleRowAccent;
    badge?: React.ReactNode;
    endAdornment?: React.ReactNode;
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
        accent,
        badge,
        endAdornment,
        highlighted,
        leading,
        progress,
        progressColor = 'primary',
        state,
        subtitle,
        title,
        trailing,
        trailingAdornment,
    } = props;

    const isMuted = state === 'muted';
    const isPast = state === 'past';
    const isSubdued = isMuted || isPast;
    const clampedProgress =
        !isSubdued && typeof progress === 'number'
            ? clampProgress(progress)
            : undefined;

    return (
        <Box sx={{ minWidth: 0, width: '100%' }}>
            <Stack
                direction="row"
                spacing={1.5}
                sx={{ alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
                { !!leading &&
                    <Box sx={{ alignItems: 'center', display: 'inline-flex', flexShrink: 0 }}>
                        {leading}
                    </Box> }
                <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                        <RowTitle
                            accent={isSubdued ? undefined : accent}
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
                    <Stack
                        direction="row"
                        spacing={0.75}
                        sx={{ alignItems: 'center', flexShrink: 0 }}>
                        {trailingAdornment}
                        { !!trailing &&
                            <RowTrailing
                                accent={isSubdued ? undefined : accent}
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
                    accent={isSubdued ? undefined : accent}
                    color={progressColor}
                    value={clampedProgress}
                    variant="determinate" /> }
        </Box>
    );
}

function isSubduedRow(rowState: ScheduleListRowState): boolean {
    return rowState === 'muted' || rowState === 'past';
}

/**
 * Shared base surface variants for segmented, active, muted, and past schedule rows.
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
            props: (props: { rowState: ScheduleListRowState }) => isSubduedRow(props.rowState),
            style: {
                backgroundColor: mutedRowSurface(theme),
            },
        },
    ];
}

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
 * Shared debossed hatch stripe variants for hidden schedule rows (`<ScheduleListRow>` and
 * `<ExpandableScheduleRow>`).
 */
export function scheduleRowStripeVariants(theme: Theme) {
    const palette = (theme.vars || theme).palette;

    const lightStripe = mixColor(palette.text.primary, 3.2);
    const darkStripe = mixColor(palette.common.black, 7.5);
    const lightPastStripe = mixColor(palette.text.primary, 2);
    const darkPastStripe = mixColor(palette.common.black, 4.5);

    return [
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
            props: (props: { isHidden?: boolean; rowState: ScheduleListRowState }) =>
                !!props.isHidden && isSubduedRow(props.rowState),
            style: {
                backgroundImage: debossedHatch(lightPastStripe),
                ...theme.applyStyles('dark', {
                    backgroundImage: debossedHatch(darkPastStripe),
                }),
            },
        },
    ];
}

/**
 * Shared hover surface variants for segmented, active, muted, and past interactive schedule rows.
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
            props: (props: { expanded?: boolean; rowState: ScheduleListRowState }) =>
                (!whenCollapsed || !props.expanded) && isSubduedRow(props.rowState),
            style: {
                '&:hover': {
                    backgroundColor: mixColor(palette.text.primary, 8, palette.m3.sheet),
                },
            },
        },
    ];
}

const RowTitle = styled(Typography, {
    shouldForwardProp: prop =>
        prop !== 'accent' &&
        prop !== 'hasSubtitle' &&
        prop !== 'highlighted' &&
        prop !== 'isMuted' &&
        prop !== 'isPast',
})<{
    accent?: ScheduleRowAccent;
    hasSubtitle: boolean;
    highlighted: boolean;
    isMuted: boolean;
    isPast: boolean;
}>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: palette.text.primary,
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
                props: { isMuted: true },
                style: {
                    color: palette.text.secondary,
                },
            },
            {
                props: { isPast: true },
                style: {
                    color: palette.text.disabled,
                    textDecoration: 'line-through',
                },
            },
            ...([ 'tileAccentC', 'tileAccentD', 'tileAccentE', 'tileAccentF' ] as const).map(
                accent => ({
                    props: { accent },
                    style: {
                        color: palette.m3[accent].text,
                    },
                })),
        ],
    };
});

const RowTrailing = styled(Typography, {
    shouldForwardProp: prop =>
        prop !== 'accent' && prop !== 'highlighted' && prop !== 'isMuted' && prop !== 'isPast',
})<{
    accent?: ScheduleRowAccent;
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
                style: {
                    color: palette.primary.main,
                    fontWeight: 600,
                },
            },
            {
                props: { isMuted: true },
                style: {
                    color: palette.text.disabled,
                },
            },
            {
                props: { isPast: true },
                style: {
                    color: palette.text.disabled,
                    textDecoration: 'line-through',
                },
            },
            ...([ 'tileAccentC', 'tileAccentD', 'tileAccentE', 'tileAccentF' ] as const).map(
                accent => ({
                    props: { accent },
                    style: {
                        color: palette.m3[accent].text,
                        opacity: 0.85,
                    },
                })),
            ...([ 'tileAccentC', 'tileAccentD', 'tileAccentE', 'tileAccentF' ] as const).map(
                accent => ({
                    props: { accent, highlighted: true },
                    style: {
                        color: palette.m3[accent].text,
                        fontWeight: 600,
                        opacity: 1,
                    },
                })),
        ],
    };
});

/**
 * Props accepted by `<ExpandChevron>`.
 */
interface ExpandChevronProps {
    accent?: ScheduleRowAccent;
    expanded: boolean;
    fontSize?: SvgIconProps['fontSize'];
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
    const { accent, expanded, fontSize, highlighted, isActive, isPast, sx } = props;

    return (
        <ExpandChevronWrapper
            accent={isPast ? undefined : accent}
            aria-hidden="true"
            expanded={expanded}
            highlighted={highlighted}
            isActive={isActive}
            isPast={isPast}
            sx={sx}>
            <KeyboardArrowDownIcon fontSize={fontSize} />
        </ExpandChevronWrapper>
    );
}

const ExpandChevronWrapper = styled('span', {
    shouldForwardProp: prop =>
        prop !== 'accent' &&
        prop !== 'expanded' &&
        prop !== 'highlighted' &&
        prop !== 'isActive' &&
        prop !== 'isPast',
})<{
    accent?: ScheduleRowAccent;
    expanded: boolean;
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
        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
        },
        variants: [
            {
                props: { isActive: true },
                style: { color: palette.primary.main },
            },
            {
                props: { expanded: true },
                style: { transform: 'rotate(180deg)' },
            },
            {
                props: { expanded: true, highlighted: true },
                style: { color: palette.secondary.contrastText },
            },
            {
                props: { isPast: true },
                style: { color: palette.text.disabled },
            },
            ...([ 'tileAccentC', 'tileAccentD', 'tileAccentE', 'tileAccentF' ] as const).map(
                accent => ({
                    props: { accent },
                    style: {
                        color: palette.m3[accent].text,
                        opacity: 0.85,
                    },
                })),
        ],
    };
});
