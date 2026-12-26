// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { ChipTypeMap } from '@mui/material/Chip';
import type { ExtendButtonBase } from '@mui/material/ButtonBase';
import CheckIcon from '@mui/icons-material/Check';
import Chip, { chipClasses } from '@mui/material/Chip';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import { TeamDot } from './TeamDot';
import { mixColor } from '../lib/scheduleStyles';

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
     * Optional dark-mode team identity colour rendered as a leading dot while inactive.
     */
    colourDark?: string;

    /**
     * Whether interaction is temporarily disabled.
     */
    disabled?: boolean;

    /**
     * Optional leading icon displayed while inactive when `colour` is omitted.
     */
    icon?: React.ReactNode;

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
 * Transitions to a tonal secondary pill with a leading check icon when active, keeping a fixed
 * leading icon slot and reserving bold label width so chip widths never shift on toggle.
 */
export function FilterChip(props: FilterChipProps) {
    const { active, colour, colourDark, disabled = false, icon, label, onClick } = props;

    return (
        <StyledFilterChip
            active={active}
            aria-pressed={active}
            clickable
            component="button"
            disabled={disabled}
            icon={
                <FilterChipIconSlot>
                    { active && <CheckIcon fontSize="inherit" /> }
                    { !active && !!colour &&
                        <TeamDot color={colour} colorDark={colourDark} size={8} /> }
                    { !active && !colour && (icon ?? <GridViewOutlinedIcon fontSize="inherit" />) }
                </FilterChipIconSlot>
            }
            label={
                <FilterChipLabel data-label={label}>
                    <span>{label}</span>
                </FilterChipLabel>
            }
            onClick={onClick}
            type="button" />
    );
}

const FilterChipIconSlot = styled('span')({
    alignItems: 'center',
    display: 'inline-flex',
    flexShrink: 0,
    height: 14,
    justifyContent: 'center',
    width: 14,
});

const FilterChipLabel = styled('span')({
    alignItems: 'center',
    display: 'inline-grid',
    '&::after': {
        content: 'attr(data-label)',
        fontWeight: 600,
        gridArea: '1 / 1',
        height: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        userSelect: 'none',
        visibility: 'hidden',
    },
    '& > span': {
        gridArea: '1 / 1',
        textAlign: 'center',
    },
});

const StyledFilterChip = styled(Chip, {
    shouldForwardProp: prop => prop !== 'active',
})<{ active: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.background.paper,
        color: palette.text.secondary,
        flexShrink: 0,
        fontWeight: 500,
        gap: theme.spacing(0.75),
        height: 30,
        lineHeight: 1,
        paddingLeft: theme.spacing(1.5),
        paddingRight: theme.spacing(1.5),
        transition: theme.transitions.create([ 'background-color', 'color', 'transform' ], {
            duration: theme.transitions.duration.shorter,
        }),
        [`& .${chipClasses.icon}`]: {
            color: 'inherit',
            fontSize: 'inherit',
            margin: 0,
        },
        [`& .${chipClasses.label}`]: {
            padding: 0,
        },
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
}) as ExtendButtonBase<ChipTypeMap<{ active: boolean }>>;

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
            colourLight={colourLight}
            icon={showDot ? <TeamDot color="currentColor" size={6} /> : undefined}
            label={label}
            variant="tonal" />
    );

    if (title)
        return <Tooltip title={title}>{pill}</Tooltip>;

    return pill;
}

const StyledTeamChip = styled(Chip, {
    shouldForwardProp: prop => prop !== 'colourDark' && prop !== 'colourLight',
})<{ colourDark: string; colourLight: string }>(({ colourDark, colourLight, theme }) => ({
    backgroundColor: mixColor(colourLight, 14),
    boxShadow: `inset 0 0 0 1px ${mixColor(colourLight, 24)}`,
    color: colourLight,
    ...theme.applyStyles('dark', {
        backgroundColor: mixColor(colourDark, 16),
        boxShadow: `inset 0 0 0 1px ${mixColor(colourDark, 28)}`,
        color: colourDark,
    }),
}));
