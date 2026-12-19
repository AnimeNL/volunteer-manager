// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type SvgIcon from '@mui/material/SvgIcon';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { IconBadge } from '../components/IconBadge';
import { InteractiveSurface } from '../components/InteractiveSurface';
import { mixColor } from '../lib/scheduleStyles';

/**
 * Accent slot key identifying which analogous palette tone a supporting tile uses.
 */
export type TileAccentKey =
    'tileAccentA' | 'tileAccentB' | 'tileAccentC' | 'tileAccentD' | 'tileAccentE' | 'tileAccentF';

/**
 * Layout variant for `<OverviewTile>`:
 * - `action`: vertical card for the supporting grid (icon + optional badge on top, label below).
 * - `compact`: single-row horizontal bar for secondary resource tiles.
 * - `hero`: horizontal primary-emphasis tile (e.g. ticket CTA).
 */
type OverviewTileLayout = 'action' | 'compact' | 'hero';

/**
 * CSS variable palette token mapping for each tile accent key.
 */
function resolveTileToneCss(accent?: TileAccentKey) {
    if (accent) {
        const prefix = `--mui-palette-m3-${accent}`;
        return {
            background: `var(${prefix}-background)`,
            icon: `var(${prefix}-icon)`,
            iconBackground: `var(${prefix}-iconBackground)`,
            text: `var(${prefix}-text)`,
        };
    }

    return {
        background: 'var(--mui-palette-primary-main)',
        icon: 'var(--mui-palette-primary-contrastText)',
        iconBackground: mixColor('var(--mui-palette-primary-contrastText)', 18),
        text: 'var(--mui-palette-primary-contrastText)',
    };
}

/**
 * Props accepted by the `<OverviewTile>` component.
 */
interface OverviewTileProps {
    /**
     * Analogous M3 accent tone. Omit to render using the primary accent colour.
     */
    accent?: TileAccentKey;

    /**
     * Positive unread/pending count rendered as a pulsing notification pill when the tile is not
     * dismissible.
     */
    badge?: number;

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
     * Visual layout variant for the tile. Defaults to `'action'`.
     */
    layout?: OverviewTileLayout;

    /**
     * Optional dismissal handler; when provided, renders a top-right close button.
     */
    onDismiss?: () => void;

    /**
     * Optional secondary caption displayed beneath `label`.
     */
    subtitle?: string;
}

/**
 * Tonal Bento tile rendered inside `<OverviewTiles>` supporting hero, vertical action, and
 * compact horizontal layouts on a shared `<InteractiveSurface>`.
 */
export function OverviewTile(props: OverviewTileProps) {
    const {
        accent,
        badge,
        href,
        icon: Icon,
        label,
        layout = 'action',
        onDismiss,
        subtitle,
    } = props;

    const tone = resolveTileToneCss(accent);

    const isCompact = layout === 'compact';
    const isHero = layout === 'hero';
    const isHorizontal = isCompact || isHero;
    const hasBadge = !isHero && !!badge && badge > 0 && !onDismiss;

    const iconBadge = (
        <IconBadge size="sm" surface={{ background: tone.iconBackground, color: tone.icon }}>
            <Icon fontSize="small" />
        </IconBadge>
    );

    const labelBlock = (
        <Box sx={{
            maxWidth: '100%',
            minWidth: 0,
            ...(isCompact ? { flex: '1 1 auto' } : undefined),
            ...(isHorizontal && onDismiss ? { pr: 4 } : undefined),
        }}>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                <Typography
                    noWrap
                    sx={{ fontWeight: hasBadge ? 600 : undefined, lineHeight: 1.2 }}
                    variant={isHero ? 'subtitle1' : 'subtitle2'}>
                    {label}
                </Typography>
                <ArrowForwardIcon
                    data-tile-arrow=""
                    fontSize="inherit"
                    sx={{
                        flexShrink: 0,
                        opacity: hasBadge ? 0.85 : 0.55,
                        transition: 'opacity 200ms ease-out, transform 200ms ease-out',
                    }} />
            </Stack>
            { !!subtitle &&
                <Typography
                    noWrap
                    sx={{
                        display: 'block',
                        lineHeight: isHero ? undefined : 1.25,
                        mt: isHero ? 0 : 0.25,
                        opacity: isHero ? 0.82 : 0.78,
                    }}
                    variant="caption">
                    {subtitle}
                </Typography> }
        </Box>
    );

    const countBadge = hasBadge ? (
        <Chip
            aria-label={`${badge} unread`}
            color="error"
            label={
                <Stack direction="row" spacing={0.625} sx={{ alignItems: 'center' }}>
                    <TileCountDot aria-hidden="true" />
                    <span>{badge}</span>
                </Stack>
            }
            size="small"
            sx={{ flexShrink: 0, fontWeight: 600 }} />
    ) : null;

    return (
        <Box sx={{ height: '100%', position: 'relative' }}>
            <TileSurface accent={accent} compact={isCompact} href={href} surface="none">
                <TileWatermark
                    aria-hidden="true"
                    compact={isCompact}
                    data-tile-watermark=""
                    sx={{ color: tone.icon }}>
                    <Icon sx={{ fontSize: 'inherit' }} />
                </TileWatermark>
                <Stack
                    direction={isHorizontal ? 'row' : 'column'}
                    spacing={isHero ? 1.5 : 1.25}
                    sx={{
                        alignItems: isHorizontal ? 'center' : 'flex-start',
                        height: '100%',
                        justifyContent: isHorizontal ? 'flex-start' : 'space-between',
                        minWidth: 0,
                        position: 'relative',
                        width: '100%',
                        zIndex: 1,
                    }}>
                    { isHorizontal && iconBadge }
                    { !isHorizontal &&
                        <Stack direction="row" spacing={1} sx={{
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            width: '100%',
                        }}>
                            {iconBadge}
                            {countBadge}
                        </Stack> }
                    {labelBlock}
                </Stack>
            </TileSurface>
            { !!onDismiss &&
                <TileDismissButton
                    aria-label={`Dismiss ${label}`}
                    onClick={onDismiss}
                    size="small"
                    sx={{ color: tone.text }}>
                    <CloseIcon fontSize="small" />
                </TileDismissButton> }
        </Box>
    );
}

/**
 * Pulsing live indicator dot rendered inside the unread count chip.
 */
const TileCountDot = styled('span')({
    backgroundColor: 'currentColor',
    borderRadius: '50%',
    display: 'inline-block',
    height: 6,
    position: 'relative',
    width: 6,

    '&::before': {
        animation: 'schedule-pulse-ring 2.2s cubic-bezier(0, 0, 0.2, 1) infinite',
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

const TileWatermark = styled('div', {
    shouldForwardProp: prop => prop !== 'compact',
})<{ compact?: boolean }>(({ compact }) => ({
    bottom: compact ? -10 : -14,
    display: 'flex',
    fontSize: compact ? '3.5rem' : '4.5rem',
    opacity: 0.1,
    pointerEvents: 'none',
    position: 'absolute',
    right: compact ? -6 : -10,
    transform: 'rotate(-10deg)',
    transition: 'opacity 300ms ease-out, transform 300ms ease-out',
    '@media (prefers-reduced-motion: reduce)': {
        transition: 'none',
    },
}));

const TileDismissButton = styled(IconButton)(({ theme }) => ({
    opacity: 0.72,
    padding: theme.spacing(1.25),
    position: 'absolute',
    right: 2,
    top: 2,
    zIndex: 1,
    '&:hover, &:focus-visible': {
        backgroundColor: (theme.vars || theme).palette.action.hover,
        opacity: 1,
    },
}));

/**
 * Interactive flat tonal tile surface owning the hover tint and child micro-interactions.
 */
const TileSurface = styled(InteractiveSurface, {
    shouldForwardProp: prop => prop !== 'accent' && prop !== 'compact',
})<{ accent?: TileAccentKey; compact?: boolean }>(({ accent, theme }) => {
    const palette = (theme.vars || theme).palette;
    const tone = resolveTileToneCss(accent);

    return {
        backgroundColor: tone.background,
        borderRadius: theme.shape.borderRadius,
        color: tone.text,
        height: '100%',
        isolation: 'isolate',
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
            zIndex: 2,
        },

        '&:hover': {
            '&::after': {
                backgroundColor: palette.action.hover,
            },
            '& [data-tile-arrow]': {
                opacity: 1,
                transform: 'translateX(3px)',
            },
            '& [data-tile-watermark]': {
                opacity: 0.2,
                transform: 'rotate(-3deg) scale(1.12)',
            },
        },

        '@media (prefers-reduced-motion: reduce)': {
            '&:hover': {
                '& [data-tile-arrow]': {
                    transform: 'none',
                },
                '& [data-tile-watermark]': {
                    transform: 'rotate(-10deg)',
                },
            },
        },
    };
});
