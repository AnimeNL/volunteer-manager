// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { ReactNode } from 'react';
import Link from '@app/LinkProxy';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import type SvgIcon from '@mui/material/SvgIcon';
import type { Theme } from '@mui/material/styles';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { keyframes, styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';
import { useActivityRippleKey } from '../components/InteractiveSurface';

import { kIconBadgeSmBorderRadiusPx, kPillBorderRadius } from '../Constants';

/**
 * Accent slot key identifying which analogous palette tone a supporting tile uses.
 */
export type TileAccentKey =
    'tileAccentA' | 'tileAccentB' | 'tileAccentC' | 'tileAccentD' | 'tileAccentE' | 'tileAccentF';

/**
 * Resolves the tonal surface and foreground tokens for a tile from the M3 palette, falling back
 * to the primary accent when `accent` is omitted.
 */
function resolveTileTone(theme: Theme, accent?: TileAccentKey) {
    const palette = (theme.vars || theme).palette;
    if (accent)
        return palette.m3[accent];

    return {
        background: palette.primary.main,
        icon: palette.primary.contrastText,
        iconBackground: mixColor(palette.primary.contrastText, 18),
        text: palette.primary.contrastText,
    };
}

/**
 * Shared props accepted by overview tile components.
 */
interface OverviewTileBaseProps {
    /**
     * Analogous M3 accent tone. Omit to render using the primary accent colour.
     */
    accent?: TileAccentKey;

    /**
     * Renders a compact single-row horizontal layout for secondary resource tiles.
     */
    compact?: boolean;

    /**
     * Destination URL navigated to when the tile is activated.
     */
    href: string;

    /**
     * MUI icon component rendered in both the icon badge and the corner watermark.
     */
    icon: typeof SvgIcon;

    /**
     * Primary tile heading.
     */
    label: string;

    /**
     * Optional dismissal handler; when provided, renders a top-right close button.
     */
    onDismiss?: () => void;

    /**
     * Whether to opt the tile's `<Link>` into per-link prefetching (`prefetch={true}`).
     */
    prefetch?: boolean;
}

/**
 * Props accepted by the `<OverviewHeroTile>` component.
 */
interface OverviewHeroTileProps extends OverviewTileBaseProps {
    /**
     * Secondary caption displayed beneath `label`.
     */
    subtitle?: string;
}

/**
 * Props accepted by the internal `<OverviewTileFrame>` surface wrapper.
 */
interface OverviewTileFrameProps extends OverviewTileBaseProps {
    children: ReactNode;
}

/**
 * Shared interactive surface owning the tile background, corner watermark, and optional dismiss
 * button for both hero and supporting action tiles.
 */
function OverviewTileFrame(props: OverviewTileFrameProps) {
    const { accent, children, compact, href, icon: Icon, label, onDismiss, prefetch } = props;
    const rippleKey = useActivityRippleKey();

    return (
        <TileFrameRoot accent={accent}>
            <TileSurface key={rippleKey} compact={compact} component={Link} href={href}
                         prefetch={prefetch ? true : undefined}>
                <TileWatermark aria-hidden="true" compact={compact}>
                    <Icon sx={{ fontSize: 'inherit' }} />
                </TileWatermark>
                {children}
            </TileSurface>
            { onDismiss &&
                <DismissButton
                    aria-label={`Dismiss ${label}`}
                    compact={compact}
                    onClick={onDismiss}
                    size="small">
                    <CloseIcon fontSize="small" />
                </DismissButton> }
        </TileFrameRoot>
    );
}

/**
 * Horizontal hero tile rendered inside `<OverviewTiles>` with an optional subtitle.
 */
export function OverviewHeroTile(props: OverviewHeroTileProps) {
    const { icon: Icon, label, onDismiss, subtitle, ...frameProps } = props;

    return (
        <OverviewTileFrame {...frameProps} icon={Icon} label={label} onDismiss={onDismiss}>
            <Stack direction="row" spacing={1.5} sx={{
                alignItems: 'center',
                height: '100%',
                minWidth: 0,
                position: 'relative',
                width: '100%',
                zIndex: 1,
            }}>
                <TileBadge>
                    <Icon fontSize="small" />
                </TileBadge>
                <Box sx={{ maxWidth: '100%', minWidth: 0, pr: onDismiss ? 4 : 0 }}>
                    <Stack direction="row" spacing={0.5}
                           sx={{ alignItems: 'center', minWidth: 0 }}>
                        <Typography variant="subtitle1" noWrap sx={{ lineHeight: 1.2 }}>
                            {label}
                        </Typography>
                        <TileArrow fontSize="inherit" />
                    </Stack>
                    { subtitle &&
                        <Typography variant="caption" noWrap
                                    sx={{ display: 'block', opacity: 0.82 }}>
                            {subtitle}
                        </Typography> }
                </Box>
            </Stack>
        </OverviewTileFrame>
    );
}

/**
 * Props accepted by the `<OverviewActionTile>` component.
 */
interface OverviewActionTileProps extends OverviewTileBaseProps {
    /**
     * Positive unread/pending count rendered as a pulsing notification pill when the tile is not
     * dismissible.
     */
    badge?: number;

    /**
     * Optional secondary caption displayed beneath `label` (e.g. `"Updated 2m ago"`).
     */
    subtitle?: string;
}

/**
 * Compact vertical supporting action tile rendered inside `<OverviewTiles>`.
 */
export function OverviewActionTile(props: OverviewActionTileProps) {
    const { badge, compact, icon: Icon, label, onDismiss, subtitle, ...frameProps } = props;
    const hasBadge = !!badge && badge > 0 && !onDismiss;

    const labelBlock = (
        <Box sx={{
            flex: compact ? '1 1 auto' : undefined,
            maxWidth: '100%',
            minWidth: 0,
            pr: compact && onDismiss ? 4 : 0,
        }}>
            <Stack direction="row" spacing={0.5}
                   sx={{ alignItems: 'center', minWidth: 0 }}>
                <Typography variant="subtitle2" noWrap sx={{
                    fontWeight: hasBadge ? 600 : undefined,
                    lineHeight: 1.2,
                }}>
                    {label}
                </Typography>
                <TileArrow fontSize="inherit" sx={hasBadge ? { opacity: 0.85 } : undefined} />
            </Stack>
            { subtitle &&
                <Typography variant="caption" noWrap sx={{
                    display: 'block',
                    lineHeight: 1.25,
                    mt: 0.25,
                    opacity: 0.78,
                }}>
                    {subtitle}
                </Typography> }
        </Box>
    );

    const countBadge = hasBadge ? (
        <TileCountBadge aria-label={`${badge} unread`}>
            <TileCountDot aria-hidden="true" />
            {badge}
        </TileCountBadge>
    ) : null;

    return (
        <OverviewTileFrame
            {...frameProps}
            compact={compact}
            icon={Icon}
            label={label}
            onDismiss={onDismiss}>
            { compact ? (
                <Stack direction="row" spacing={1.25} sx={{
                    alignItems: 'center',
                    height: '100%',
                    minWidth: 0,
                    position: 'relative',
                    width: '100%',
                    zIndex: 1,
                }}>
                    <TileBadge>
                        <Icon fontSize="small" />
                    </TileBadge>
                    {labelBlock}
                    {countBadge}
                </Stack>
            ) : (
                <Stack spacing={1.25} sx={{
                    alignItems: 'flex-start',
                    height: '100%',
                    justifyContent: 'space-between',
                    minWidth: 0,
                    position: 'relative',
                    width: '100%',
                    zIndex: 1,
                }}>
                    <Stack direction="row" spacing={1} sx={{
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        width: '100%',
                    }}>
                        <TileBadge>
                            <Icon fontSize="small" />
                        </TileBadge>
                        {countBadge}
                    </Stack>
                    {labelBlock}
                </Stack>
            ) }
        </OverviewTileFrame>
    );
}

/**
 * Positioning container that exposes the resolved tile tone as CSS variables for all descendants.
 */
const TileFrameRoot = styled(Box, {
    shouldForwardProp: prop => prop !== 'accent',
})<{ accent?: TileAccentKey }>(({ accent, theme }) => {
    const tone = resolveTileTone(theme, accent);

    return {
        '--tile-bg': tone.background,
        '--tile-icon': tone.icon,
        '--tile-icon-bg': tone.iconBackground,
        '--tile-text': tone.text,
        height: '100%',
        position: 'relative',
    };
});

/**
 * Top-right dismiss icon button inheriting the tile's tonal foreground colour.
 */
const DismissButton = styled(IconButton, {
    shouldForwardProp: prop => prop !== 'compact',
})<{ compact?: boolean }>(({ theme }) => ({
    color: 'var(--tile-text)',
    opacity: 0.4,
    padding: theme.spacing(0.75),
    position: 'absolute',
    right: theme.spacing(0.75),
    top: theme.spacing(0.75),
    zIndex: 1,

    '&:hover, &:focus-visible': {
        backgroundColor: (theme.vars || theme).palette.action.hover,
        opacity: 1,
    },

    variants: [
        {
            props: { compact: true },
            style: {
                top: '50%',
                transform: 'translateY(-50%)',
            },
        },
    ],
}));

/**
 * Expanding ring animation for the live dot inside `<TileCountBadge>`.
 */
const kPingDot = keyframes`
    0% { opacity: 0.85; transform: scale(1); }
    70%, 100% { opacity: 0; transform: scale(2.1); }
`;

/**
 * Tonal squircle icon badge inside an overview tile.
 */
const TileBadge = styled(Box)(({ theme }) => ({
    alignItems: 'center',
    backgroundColor: 'var(--tile-icon-bg)',
    borderRadius: kIconBadgeSmBorderRadiusPx,
    color: 'var(--tile-icon)',
    display: 'flex',
    flexShrink: 0,
    height: theme.spacing(4),
    justifyContent: 'center',
    width: theme.spacing(4),
}));

/**
 * Top-right semantic error pill displaying an unread count alongside a live status dot.
 */
const TileCountBadge = styled('span')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.error.main,
        borderRadius: kPillBorderRadius,
        color: palette.error.contrastText,
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 600,
        gap: theme.spacing(0.625),
        lineHeight: 1.35,
        padding: theme.spacing(0.25, 0.875),
    };
});

/**
 * Pulsing live indicator dot rendered inside `<TileCountBadge>`.
 */
const TileCountDot = styled('span')({
    backgroundColor: 'currentColor',
    borderRadius: '50%',
    display: 'inline-block',
    height: 6,
    position: 'relative',
    width: 6,

    '&::before': {
        animation: `${kPingDot} 2.2s cubic-bezier(0, 0, 0.2, 1) infinite`,
        backgroundColor: 'currentColor',
        borderRadius: '50%',
        content: '""',
        inset: 0,
        position: 'absolute',
    },

    '@media (prefers-reduced-motion: reduce)': {
        '&::before': {
            animation: 'none',
            opacity: 0,
        },
    },
});

/**
 * Decorative corner watermark icon animated via CSS variables controlled by `<TileSurface>`.
 */
const TileWatermark = styled(Box, {
    shouldForwardProp: prop => prop !== 'compact',
})<{ compact?: boolean }>(({ theme }) => ({
    bottom: -14,
    color: 'var(--tile-icon)',
    display: 'flex',
    fontSize: '4.5rem',
    opacity: 'var(--tile-watermark-opacity, 0.1)',
    pointerEvents: 'none',
    position: 'absolute',
    right: -10,
    transform: 'var(--tile-watermark-transform, rotate(-10deg))',
    transition: theme.transitions.create([ 'opacity', 'transform' ], {
        duration: theme.transitions.duration.standard,
        easing: theme.transitions.easing.easeOut,
    }),

    variants: [
        {
            props: { compact: true },
            style: {
                bottom: -10,
                fontSize: '3.5rem',
                right: -6,
            },
        },
    ],
}));

/**
 * Trailing directional arrow icon animated via CSS variables controlled by `<TileSurface>`.
 */
const TileArrow = styled(ArrowForwardIcon)(({ theme }) => ({
    flexShrink: 0,
    opacity: 'var(--tile-arrow-opacity, 0.55)',
    transform: 'var(--tile-arrow-transform, none)',
    transition: theme.transitions.create([ 'opacity', 'transform' ], {
        duration: theme.transitions.duration.shorter,
        easing: theme.transitions.easing.easeOut,
    }),
}));

/**
 * Interactive flat tonal tile surface owning the hover tint and CSS variable transitions.
 */
const TileSurface = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'compact',
})<{ compact?: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: 'var(--tile-bg)',
        borderRadius: theme.shape.borderRadius,
        color: 'var(--tile-text)',
        height: '100%',
        minHeight: 80,
        overflow: 'hidden',
        padding: theme.spacing(1.5),
        position: 'relative',
        textAlign: 'left',
        textDecoration: 'none',
        width: '100%',

        variants: [
            {
                props: { compact: true },
                style: {
                    minHeight: 54,
                    padding: theme.spacing(1.25, 1.5),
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
        },

        '&:hover': {
            '--tile-arrow-opacity': 1,
            '--tile-arrow-transform': 'translateX(3px)',
            '--tile-watermark-opacity': 0.2,
            '--tile-watermark-transform': 'rotate(-3deg) scale(1.12)',

            '&::after': {
                backgroundColor: palette.action.hover,
            },
        },

        '@media (prefers-reduced-motion: reduce)': {
            '&:hover': {
                '--tile-arrow-transform': 'none',
                '--tile-watermark-transform': 'rotate(-10deg)',
            },
        },
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<{ compact?: boolean }>>;
