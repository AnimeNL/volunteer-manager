// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import ButtonBase from '@mui/material/ButtonBase';
import CheckIcon from '@mui/icons-material/Check';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import { TeamDot } from './TeamDot';
import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/**
 * Semantic Material Design 3 severity tones supported by `<StatusChip>`.
 */
type StatusChipSeverity = 'error' | 'info' | 'primary' | 'secondary' | 'success' | 'warning';

/**
 * Props accepted by `<FilterChip>`.
 */
interface FilterChipProps {
    /**
     * Whether this filter option is currently selected.
     */
    active: boolean;

    /**
     * Optional team identity colour rendered as a leading dot while inactive.
     */
    colour?: string;

    /**
     * Whether interaction is temporarily disabled.
     */
    disabled?: boolean;

    /**
     * Concise filter label displayed inside the chip.
     */
    label: string;

    /**
     * Callback invoked when the chip is activated.
     */
    onClick: () => void;
}

/**
 * Interactive 30px Material Design 3 filter pill used for team filtering and selection groups.
 * Transitions to a tonal secondary pill with a leading check icon when active.
 */
export function FilterChip(props: FilterChipProps) {
    const { active, colour, disabled = false, label, onClick } = props;

    return (
        <StyledFilterChip
            active={active}
            aria-pressed={active}
            disabled={disabled}
            onClick={onClick}
            type="button">
            { active && <CheckIcon fontSize="inherit" /> }
            { !active && !!colour && <TeamDot color={colour} size={8} /> }
            <span>{label}</span>
        </StyledFilterChip>
    );
}

const StyledFilterChip = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'active',
})<{ active: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.background.paper,
        borderRadius: kPillBorderRadius,
        boxShadow: `inset 0 0 0 1px ${palette.divider}`,
        color: palette.text.secondary,
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 500,
        gap: theme.spacing(0.75),
        height: 30,
        justifyContent: 'center',
        lineHeight: 1,
        paddingLeft: theme.spacing(1.5),
        paddingRight: theme.spacing(1.5),
        transition: theme.transitions.create([ 'background-color', 'color', 'transform' ], {
            duration: theme.transitions.duration.shorter,
        }),
        whiteSpace: 'nowrap',

        '&:hover': {
            backgroundColor: palette.action.hover,
        },
        '&:active': {
            transform: 'scale(0.97)',
        },
        '&:disabled': {
            color: palette.text.disabled,
            opacity: 0.6,
        },

        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
            '&:active': {
                transform: 'none',
            },
        },

        variants: [
            {
                props: { active: true },
                style: {
                    backgroundColor: palette.secondary.main,
                    boxShadow: 'none',
                    color: palette.secondary.contrastText,
                    fontWeight: 600,
                    '&:hover': {
                        backgroundColor:
                            mixColor(palette.secondary.main, 88, palette.secondary.contrastText),
                    },
                },
            },
        ],
    };
});

/**
 * Props accepted by `<StatusChip>`.
 */
interface StatusChipProps {
    /**
     * Optional leading icon element.
     */
    icon?: React.ReactNode;

    /**
     * Concise status text rendered inside the chip.
     */
    label: React.ReactNode;

    /**
     * Material Design 3 tonal severity preset.
     */
    severity: StatusChipSeverity;
}

/**
 * Compact 22px Material Design 3 tonal status chip sharing the same surface blending and hairline
 * ring language as `<Badge>`.
 */
export function StatusChip(props: StatusChipProps) {
    const { icon, label, severity } = props;

    return (
        <StyledStatusChip severity={severity}>
            {icon}
            <span>{label}</span>
        </StyledStatusChip>
    );
}

const StyledStatusChip = styled('span', {
    shouldForwardProp: prop => prop !== 'severity',
})<{ severity: StatusChipSeverity }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: theme.typography.caption.fontSize,
        fontVariantNumeric: 'tabular-nums',
        fontWeight: 600,
        gap: 4,
        height: 22,
        justifyContent: 'center',
        lineHeight: 1,
        paddingLeft: theme.spacing(1),
        paddingRight: theme.spacing(1),
        whiteSpace: 'nowrap',

        variants: [
            {
                props: { severity: 'secondary' },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                },
            },
            ...([ 'error', 'info', 'primary', 'success', 'warning' ] as const).map(severity => ({
                props: { severity },
                style: {
                    backgroundColor: mixColor(palette[severity].main, 15),
                    boxShadow: `inset 0 0 0 1px ${mixColor(palette[severity].main, 24)}`,
                    color: palette[severity].main,
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette[severity].main, 20),
                        boxShadow: `inset 0 0 0 1px ${mixColor(palette[severity].main, 30)}`,
                    }),
                },
            })),
        ],
    };
});

/**
 * Props accepted by `<TeamChip>`.
 */
interface TeamChipProps {
    /**
     * Accessible label applied when the chip shows a terse count or abbreviation.
     */
    'aria-label'?: string;

    /**
     * Hex colour used in dark mode.
     */
    colourDark: string;

    /**
     * Hex colour used in light mode.
     */
    colourLight: string;

    /**
     * Text or numeric label rendered inside the pill.
     */
    label: React.ReactNode;

    /**
     * Whether to render a leading team colour dot. Defaults to `true`.
     */
    showDot?: boolean;

    /**
     * Optional tooltip displayed on hover or focus.
     */
    title?: string;
}

/**
 * Compact 22px pill tinted to a specific team’s light/dark identity colour pair with an optional
 * leading colour dot.
 */
export function TeamChip(props: TeamChipProps) {
    const {
        'aria-label': ariaLabel,
        colourDark,
        colourLight,
        label,
        showDot = true,
        title,
    } = props;

    const pill = (
        <StyledTeamChip
            aria-label={ariaLabel}
            colourDark={colourDark}
            colourLight={colourLight}>
            { showDot && <TeamDot color="currentColor" size={6} /> }
            <span>{label}</span>
        </StyledTeamChip>
    );

    if (title)
        return <Tooltip title={title}>{pill}</Tooltip>;

    return pill;
}

const StyledTeamChip = styled('span', {
    shouldForwardProp: prop => prop !== 'colourDark' && prop !== 'colourLight',
})<{ colourDark: string; colourLight: string }>(({ colourDark, colourLight, theme }) => ({
    alignItems: 'center',
    backgroundColor: mixColor(colourLight, 14),
    borderRadius: kPillBorderRadius,
    boxShadow: `inset 0 0 0 1px ${mixColor(colourLight, 24)}`,
    color: colourLight,
    display: 'inline-flex',
    flexShrink: 0,
    fontSize: theme.typography.caption.fontSize,
    fontVariantNumeric: 'tabular-nums',
    fontWeight: 600,
    gap: 4,
    height: 22,
    justifyContent: 'center',
    lineHeight: 1,
    paddingLeft: theme.spacing(1),
    paddingRight: theme.spacing(1),
    whiteSpace: 'nowrap',
    ...theme.applyStyles('dark', {
        backgroundColor: mixColor(colourDark, 16),
        boxShadow: `inset 0 0 0 1px ${mixColor(colourDark, 28)}`,
        color: colourDark,
    }),
}));
