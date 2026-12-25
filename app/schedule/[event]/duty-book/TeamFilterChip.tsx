// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Chip, { chipClasses } from '@mui/material/Chip';
import { styled } from '@mui/material/styles';

import { TeamDot } from '../components/TeamDot';

/**
 * Props accepted by `<TeamFilterChip>`.
 */
interface TeamFilterChipProps {
    active: boolean;
    colour?: string;
    disabled?: boolean;
    label: string;
    onClick: () => void;
}

/**
 * Interactive 28px outlined filter chip used for Duty Book team filtering and incident team
 * selection, transitioning to a filled secondary pill when active.
 */
export function TeamFilterChip(props: TeamFilterChipProps) {
    const { active, colour, disabled, label, onClick } = props;

    return (
        <FilterChip
            aria-pressed={active}
            clickable={!disabled}
            color={active ? 'secondary' : 'default'}
            disabled={disabled}
            icon={ colour ? <TeamDot color={colour} size={8} /> : undefined }
            label={label}
            onClick={onClick}
            variant={active ? 'filled' : 'outlined'} />
    );
}

const FilterChip = styled(Chip)(({ theme }) => ({
    flexShrink: 0,
    height: 28,
    [`& .${chipClasses.label}`]: {
        paddingLeft: theme.spacing(1.375),
        paddingRight: theme.spacing(1.375),
    },
    [`& .${chipClasses.icon}`]: {
        marginLeft: theme.spacing(1.25),
        marginRight: theme.spacing(-0.625),
    },
}));
