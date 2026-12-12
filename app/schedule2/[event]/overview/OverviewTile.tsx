// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type SvgIcon from '@mui/material/SvgIcon';
import type { Theme } from '@mui/material/styles';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { keyframes, styled, useTheme } from '@mui/material/styles';

import { InteractiveSurface } from '../components/InteractiveSurface';
import { mixColor } from '../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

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

    const theme = useTheme();
    const tone = resolveTileTone(theme, accent);

    const isCompact = layout === 'compact';
    const isHero = layout === 'hero';
    const isHorizontal = isCompact || isHero;
    const hasBadge = !isHero && !!badge && badge > 0 && !onDismiss;

    const iconBadge = (
        <Box sx={{
            alignItems: 'center',
            bgcolor: tone.iconBackground,
            borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
            color: tone.icon,
            display: 'flex',
            flexShrink: 0,
            height: 32,
            justifyContent: 'center',
            width: 32,
        }}>
            <Icon fontSize="small" />
        </Box>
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
            { subtitle &&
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
                <Box
                    aria-hidden="true"
                    data-tile-watermark=""
                    sx={{
                        bottom: isCompact ? -10 : -14,
                        color: tone.icon,
                        display: 'flex',
                        fontSize: isCompact ? '3.5rem' : '4.5rem',
                        opacity: 0.1,
                        pointerEvents: 'none',
                        position: 'absolute',
                        right: isCompact ? -6 : -10,
                        transform: 'rotate(-10deg)',
                        transition: 'opacity 300ms ease-out, transform 300ms ease-out',
                    }}>
                    <Icon sx={{ fontSize: 'inherit' }} />
                </Box>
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
            { onDismiss &&
                <IconButton
                    aria-label={`Dismiss ${label}`}
                    onClick={onDismiss}
                    size="small"
                    sx={{
                        color: tone.text,
                        opacity: 0.72,
                        p: 1.25,
                        position: 'absolute',
                        right: 2,
                        top: 2,
                        zIndex: 1,
                        '&:hover, &:focus-visible': {
                            bgcolor: 'action.hover',
                            opacity: 1,
                        },
                    }}>
                    <CloseIcon fontSize="small" />
                </IconButton> }
        </Box>
    );
}

/**
 * Expanding ring animation for the live dot inside the unread count chip.
 */
const kPingDot = keyframes`
    0% { opacity: 0.85; transform: scale(1); }
    70%, 100% { opacity: 0; transform: scale(2.1); }
`;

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
 * Interactive flat tonal tile surface owning the hover tint and child micro-interactions.
 */
const TileSurface = styled(InteractiveSurface, {
    shouldForwardProp: prop => prop !== 'accent' && prop !== 'compact',
})<{ accent?: TileAccentKey; compact?: boolean }>(({ accent, theme }) => {
    const palette = (theme.vars || theme).palette;
    const tone = resolveTileTone(theme, accent);

    return {
        backgroundColor: tone.background,
        borderRadius: theme.shape.borderRadius,
        color: tone.text,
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
