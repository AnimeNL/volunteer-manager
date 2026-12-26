// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import AddCircleOutlineOutlinedIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CheckOutlinedIcon from '@mui/icons-material/CheckOutlined';
import Collapse from '@mui/material/Collapse';
import RemoveCircleOutlineOutlinedIcon from '@mui/icons-material/RemoveCircleOutlineOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';

import type { ScheduleChangeKind } from '@lib/event';
import type { VolunteerScheduleChanges } from './ScheduleChangeTracker';
import { mixColor } from '../lib/scheduleStyles';
import { useScheduleAction } from '../lib/useScheduleAction';

import { kCollapseTimeoutMs } from '../Constants';

import { acknowledgeScheduleChanges } from './ScheduleChangesActions';

const kMaxVisibleChanges = 4;

const kChangeKindPresentation: Record<ScheduleChangeKind, {
    color: string;
    icon: typeof AddCircleOutlineOutlinedIcon;
    label: string;
}> = {
    added: { color: 'success.main', icon: AddCircleOutlineOutlinedIcon, label: 'Added' },
    changed: { color: 'warning.main', icon: SwapHorizOutlinedIcon, label: 'Shift changed' },
    moved: { color: 'warning.main', icon: ScheduleOutlinedIcon, label: 'Time changed' },
    removed: { color: 'error.main', icon: RemoveCircleOutlineOutlinedIcon, label: 'Removed' },
};

/** Props accepted by `<ScheduleChangesBanner>`. */
interface ScheduleChangesBannerProps {
    changes: VolunteerScheduleChanges['changes'];
    eventSlug: string;
    sinceLabel: string;
}

/**
 * Inline warning alert shown on `/schedule/[event]/schedule` when shifts changed since the
 * volunteer last acknowledged them. Uses a fixed 20px icon track so rows align consistently.
 */
export function ScheduleChangesBanner(props: ScheduleChangesBannerProps) {
    const { changes, eventSlug, sinceLabel } = props;
    const [ dismissed, setDismissed ] = useState(false);
    const [ expanded, setExpanded ] = useState(false);
    const { pending: isPending, run } = useScheduleAction();

    const hiddenCount = Math.max(0, changes.length - kMaxVisibleChanges);
    const visibleChanges = expanded || hiddenCount === 0
        ? changes
        : changes.slice(0, kMaxVisibleChanges);

    const handleDismiss = () => run(() => acknowledgeScheduleChanges({ event: eventSlug }), {
        errorMessage: 'Unable to dismiss schedule updates.',
        onError: () => setDismissed(false),
        onStart: () => setDismissed(true),
        successMessage: 'Schedule updates marked as seen.',
        toastKey: 'schedule-changes-dismissed',
    });

    const heading = changes.length === 1
        ? '1 shift changed since your last visit'
        : `${changes.length} shifts changed since your last visit`;
    const toggleLabel = expanded ? 'Show fewer' : `Show ${hiddenCount} more`;

    return (
        <Collapse in={!dismissed} timeout={kCollapseTimeoutMs} unmountOnExit>
            <Alert severity="warning">
                <AlertTitle>{heading}</AlertTitle>
                <Stack spacing={0.75} sx={{ mt: 1 }}>
                    { visibleChanges.map(item => {
                        const presentation = kChangeKindPresentation[item.kind];
                        const Icon = presentation.icon;
                        const isRemoved = item.kind === 'removed';
                        const isMoved = item.kind === 'moved' && !!item.previousTime;
                        const title = item.kind === 'changed' && item.previousShiftName
                            ? `${item.previousShiftName} → ${item.shiftName}`
                            : item.shiftName;

                        return (
                            <Box
                                key={item.scheduleId}
                                sx={{
                                    alignItems: 'start',
                                    columnGap: 1,
                                    display: 'grid',
                                    gridTemplateColumns: '20px minmax(0, 1fr)',
                                }}>
                                <Tooltip title={presentation.label}>
                                    <Box
                                        aria-label={presentation.label}
                                        component="span"
                                        role="img"
                                        sx={{
                                            alignItems: 'center',
                                            color: presentation.color,
                                            display: 'inline-flex',
                                            height: 20,
                                            justifyContent: 'center',
                                            width: 20,
                                        }}>
                                        <Icon fontSize="small" />
                                    </Box>
                                </Tooltip>
                                <Box
                                    sx={{
                                        alignItems: 'baseline',
                                        columnGap: 1.5,
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        justifyContent: 'space-between',
                                        minWidth: 0,
                                        rowGap: 0.125,
                                    }}>
                                    <Typography
                                        color={isRemoved ? 'textSecondary' : 'textPrimary'}
                                        sx={{
                                            fontWeight: 500,
                                            textDecoration: isRemoved ? 'line-through' : 'none',
                                        }}
                                        variant="body2">
                                        {title}
                                    </Typography>
                                    <Typography
                                        color="textSecondary"
                                        sx={{
                                            fontVariantNumeric: 'tabular-nums',
                                            textDecoration: isRemoved ? 'line-through' : 'none',
                                        }}
                                        variant="caption">
                                        { isMoved &&
                                            <>
                                                <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
                                                    {item.previousTime}
                                                </Box>
                                                {' → '}
                                            </> }
                                        <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
                                            {item.time}
                                        </Box>
                                    </Typography>
                                </Box>
                            </Box>
                        );
                    }) }
                </Stack>

                { hiddenCount > 0 &&
                    <Button
                        color="warning"
                        onClick={() => setExpanded(prev => !prev)}
                        size="small"
                        sx={{ ml: -1, mt: 0.75, px: 1, py: 0.25 }}
                        variant="text">
                        {toggleLabel}
                    </Button> }

                <Stack
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 1.25 }}>
                    <Typography color="textSecondary" variant="caption">
                        Updated since {sinceLabel}
                    </Typography>
                    <Button
                        color="warning"
                        disabled={isPending}
                        onClick={handleDismiss}
                        size="small"
                        startIcon={ <CheckOutlinedIcon fontSize="small" /> }
                        sx={{
                            bgcolor: mixColor('var(--mui-palette-warning-main)', 16),
                            color: 'warning.main',
                            flexShrink: 0,
                            px: 1.5,
                            '&:hover': {
                                bgcolor: mixColor('var(--mui-palette-warning-main)', 24),
                            },
                        }}
                        variant="text">
                        Got it
                    </Button>
                </Stack>
            </Alert>
        </Collapse>
    );
}
