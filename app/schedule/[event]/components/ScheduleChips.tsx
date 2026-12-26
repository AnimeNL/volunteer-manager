// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { ChipTypeMap } from '@mui/material/Chip';
import type { ExtendButtonBase } from '@mui/material/ButtonBase';
import Box from '@mui/material/Box';
import CheckIcon from '@mui/icons-material/Check';
import Chip, { chipClasses } from '@mui/material/Chip';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import { TeamDot } from './TeamDot';
import { mixColor, omitProps } from '../lib/scheduleStyles';

/**
 * Props accepted by `<FilterChip>`.
 */
interface FilterChipProps {
    active: boolean;
    colour?: string;
    colourDark?: string;
    icon?: React.ReactNode;
    label: string;
    onClick: () => void;
}

/**
 * Interactive 30px Material Design 3 filter pill used for team filtering and selection groups.
 * Transitions to a tonal secondary pill with a leading check icon when active, keeping a fixed
 * leading icon slot and reserving bold label width so chip widths never shift on toggle.
 */
export function FilterChip(props: FilterChipProps) {
    const { active, colour, colourDark, icon, label, onClick } = props;

    return (
        <StyledFilterChip
            active={active}
            aria-pressed={active}
            clickable
            component="button"
            icon={
                <Box component="span" sx={{
                    alignItems: 'center',
                    display: 'inline-flex',
                    flexShrink: 0,
                    height: 14,
                    justifyContent: 'center',
                    width: 14,
                }}>
                    { active && <CheckIcon fontSize="inherit" /> }
                    { !active && !!colour &&
                        <TeamDot colour={colour} colourDark={colourDark} size={8} /> }
                    { !active && !colour && (icon ?? <GridViewOutlinedIcon fontSize="inherit" />) }
                </Box>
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
    '& > span': { gridArea: '1 / 1', textAlign: 'center' },
});

const StyledFilterChip = styled(Chip, {
    shouldForwardProp: omitProps('active'),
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
        paddingInline: theme.spacing(1.5),
        transition: theme.transitions.create([ 'background-color', 'color', 'transform' ], {
            duration: theme.transitions.duration.shorter,
        }),
        [`& .${chipClasses.icon}`]: { color: 'inherit', fontSize: 'inherit', margin: 0 },
        [`& .${chipClasses.label}`]: { padding: 0 },
        '&:hover': { backgroundColor: palette.action.hover },
        '&:active': { transform: 'scale(0.97)' },
        '&:disabled': { color: palette.text.disabled, opacity: 0.6 },
        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
            '&:active': { transform: 'none' },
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
    'aria-label'?: string;
    colour: string;
    colourDark: string;
    label: React.ReactNode;
    title?: string;
}

/**
 * Compact 22px pill tinted to a specific team’s light/dark identity colour pair with a leading
 * colour dot.
 */
export function TeamChip(props: TeamChipProps) {
    const { 'aria-label': ariaLabel, colour, colourDark, label, title } = props;

    const pill = (
        <StyledTeamChip
            aria-label={ariaLabel}
            colour={colour}
            colourDark={colourDark}
            icon={ <TeamDot colour="currentColor" size={6} /> }
            label={label}
            variant="tonal" />
    );

    return title ? <Tooltip title={title}>{pill}</Tooltip> : pill;
}

const StyledTeamChip = styled(Chip, {
    shouldForwardProp: omitProps('colour', 'colourDark'),
})<{ colour: string; colourDark: string }>(({ colour, colourDark, theme }) => ({
    backgroundColor: mixColor(colour, 14),
    boxShadow: `inset 0 0 0 1px ${mixColor(colour, 24)}`,
    color: colour,
    ...theme.applyStyles('dark', {
        backgroundColor: mixColor(colourDark, 16),
        boxShadow: `inset 0 0 0 1px ${mixColor(colourDark, 28)}`,
        color: colourDark,
    }),
}));
