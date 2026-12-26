// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState, useTransition } from 'react';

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
import { styled } from '@mui/material/styles';

import type { ScheduleChangeKind } from '@lib/event';
import type { VolunteerScheduleChanges } from './ScheduleChangeTracker';
import { mixColor } from '../lib/scheduleStyles';
import { useScheduleToast } from '../components/ScheduleToastProvider';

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
    const { showToast } = useScheduleToast();

    const [ dismissed, setDismissed ] = useState(false);
    const [ expanded, setExpanded ] = useState(false);
    const [ isPending, startTransition ] = useTransition();

    const hiddenCount = Math.max(0, changes.length - kMaxVisibleChanges);
    const visibleChanges = expanded || hiddenCount === 0
        ? changes
        : changes.slice(0, kMaxVisibleChanges);

    const handleDismiss = () => {
        setDismissed(true);
        startTransition(async () => {
            const result = await acknowledgeScheduleChanges({ event: eventSlug });
            if (result.success) {
                showToast({
                    key: 'schedule-changes-dismissed',
                    message: 'Schedule updates marked as seen.',
                    tone: 'success',
                });
                return;
            }

            setDismissed(false);
            showToast({
                key: 'schedule-changes-dismissed',
                message: result.error ?? 'Unable to dismiss schedule updates.',
                tone: 'error',
            });
        });
    };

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
                        const title = item.kind === 'changed' && item.previousShiftName
                            ? `${item.previousShiftName} → ${item.shiftName}`
                            : item.shiftName;
                        const timeText = item.kind === 'moved' && item.previousTime
                            ? `${item.previousTime} → ${item.time}`
                            : item.time;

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
                                            whiteSpace: 'nowrap',
                                        }}
                                        variant="caption">
                                        {timeText}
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
                    <DismissButton
                        color="warning"
                        disabled={isPending}
                        onClick={handleDismiss}
                        size="small"
                        startIcon={ <CheckOutlinedIcon fontSize="small" /> }
                        variant="text">
                        Got it
                    </DismissButton>
                </Stack>
            </Alert>
        </Collapse>
    );
}

const DismissButton = styled(Button)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: mixColor(palette.warning.main, 16),
        color: palette.warning.main,
        flexShrink: 0,
        paddingInline: theme.spacing(1.5),
        '&:hover': {
            backgroundColor: mixColor(palette.warning.main, 24),
        },
    };
});
