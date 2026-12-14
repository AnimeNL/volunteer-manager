// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import { useFormContext } from '@proxy/react-hook-form-mui';

import { alpha } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import GroupsIcon from '@mui/icons-material/Groups';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';

/**
 * Metadata for an individual subscription item within a <TeamSubscriptionGroup>.
 */
export interface TeamSubscriptionGroupItem {
    /**
     * Form field name / unique subscription ID.
     */
    id: string;

    /**
     * Short human-readable label for the subscription category.
     */
    label: string;
}

/**
 * Props accepted by the <TeamSubscriptionGroup> component.
 */
interface TeamSubscriptionGroupProps {
    /**
     * Whether a bottom divider should be rendered below this group.
     */
    divider?: boolean;

    /**
     * Subscription items belonging to this team.
     */
    items: TeamSubscriptionGroupItem[];

    /**
     * Name of the team.
     */
    teamName: string;
}

/**
 * Collapsible list row representing all subscription categories scoped to a single team.
 */
export function TeamSubscriptionGroup(props: React.PropsWithChildren<TeamSubscriptionGroupProps>) {
    const [ open, setOpen ] = useState(false);

    const { watch } = useFormContext();
    const values = watch(props.items.map(item => item.id));

    const activeItems = props.items.filter(
        (_, index) => Array.isArray(values[index]) && values[index].length > 0);

    const activeCount = activeItems.length;
    const hasActive = activeCount > 0;
    const secondary =
        hasActive ? activeItems.map(item => item.label).join(', ') : 'No active subscriptions';

    return (
        <>
            <ListItemButton divider={props.divider && !open}
                            onClick={() => setOpen(current => !current)}
                            sx={{ mx: -2, px: 2 }}>
                <ListItemIcon>
                    <GroupsIcon color={ hasActive ? 'primary' : 'disabled' } sx={theme => ({
                        transition: theme.transitions.create('color', {
                            duration: theme.transitions.duration.complex,
                        }),
                    })} />
                </ListItemIcon>
                <ListItemText primary={props.teamName}
                              secondary={secondary}
                              slotProps={{
                                  primary: { noWrap: true, variant: 'body2' },
                                  secondary: { noWrap: true, variant: 'body2' },
                              }} />
                <Stack direction="row" spacing={1.5}
                       sx={{ alignItems: 'center', flexShrink: 0, ml: 2 }}>
                    <Chip label={`${activeCount} of ${props.items.length}`} size="small"
                          sx={hasActive ? theme => ({
                              backgroundColor: alpha(theme.palette.primary.main, 0.16),
                              color: theme.palette.primary.main,
                              fontWeight: 500,
                          }) : undefined} />
                    <ExpandMoreIcon color="action" fontSize="small" sx={theme => ({
                        transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: theme.transitions.create('transform', {
                            duration: theme.transitions.duration.shortest,
                        }),
                    })} />
                </Stack>
            </ListItemButton>
            <Collapse in={open}>
                <Box sx={theme => ({
                    bgcolor: theme.palette.mode === 'dark'
                        ? 'rgba(0, 0, 0, 0.14)'
                        : 'rgba(0, 0, 0, 0.025)',
                    borderBottom: props.divider ? `1px solid ${theme.palette.divider}` : undefined,
                    mx: -2,
                    px: 2,
                })}>
                    {props.children}
                </Box>
            </Collapse>
        </>
    );
}
