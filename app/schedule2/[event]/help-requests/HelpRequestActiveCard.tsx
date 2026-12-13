// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import { TextFieldElement } from '@components/proxy/react-hook-form-mui';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import DirectionsRunOutlinedIcon from '@mui/icons-material/DirectionsRunOutlined';
import Divider from '@mui/material/Divider';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { HelpRequestEntry } from './helpRequestData';
import { HelpRequestTargetPill } from './HelpRequestTargetPill';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { mixColor } from '../lib/scheduleStyles';

import { kCardBorderRadiusPx, kPillBorderRadius } from '../Constants';

import { acknowledgeHelpRequest, closeHelpRequest } from './HelpRequestActions';

/**
 * Props accepted by `<HelpRequestActiveCard>`.
 */
interface HelpRequestActiveCardProps {
    eventSlug: string;
    highlighted?: boolean;
    request: HelpRequestEntry;
}

/**
 * Immediately actionable triage card for an active (pending or acknowledged) help request, pairing
 * status context with a one-tap Acknowledge or Resolve dialog.
 */
export function HelpRequestActiveCard(props: HelpRequestActiveCardProps) {
    const { eventSlug, highlighted = false, request } = props;

    const [ dialogOpen, setDialogOpen ] = useState(false);
    const cardRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (highlighted)
            cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [ highlighted ]);

    const isPending = request.status === 'pending';

    return (
        <>
            <ActiveCardSurface highlighted={highlighted} pending={isPending} ref={cardRef}>
                <Stack direction="row" spacing={1} useFlexGap sx={{
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                }}>
                    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                        <Stack direction="row" spacing={1} useFlexGap sx={{
                            alignItems: 'center',
                            flexWrap: 'wrap',
                        }}>
                            <HelpRequestTargetPill
                                label={request.targetLabel}
                                target={request.target} />
                            <Typography variant="subtitle2" noWrap>
                                {request.display}
                            </Typography>
                        </Stack>
                        <Typography color="textSecondary" sx={{ mt: 0.75 }} variant="body2">
                            { isPending && `Waiting for a response · ${request.receivedFull}` }
                            { !isPending &&
                                `${request.acknowledgedBy} is on their way · ` +
                                `${request.acknowledgedTime} (+${request.acknowledgedDiff})` }
                        </Typography>
                    </Box>

                    <StatusPill pending={isPending}>
                        { isPending ? 'Needs response' : 'On the way' }
                    </StatusPill>
                </Stack>

                <Divider sx={{ my: 1.25 }} />

                <Stack direction="row" spacing={1} sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                }}>
                    <Typography
                        color="textSecondary"
                        sx={{ fontVariantNumeric: 'tabular-nums' }}
                        variant="caption">
                        Requested {request.receivedTime}
                    </Typography>

                    { isPending &&
                        <ActionButton
                            color="primary"
                            disableElevation
                            onClick={() => setDialogOpen(true)}
                            size="small"
                            startIcon={ <DirectionsRunOutlinedIcon fontSize="small" /> }
                            variant="contained">
                            On my way!
                        </ActionButton> }

                    { !isPending &&
                        <ActionButton
                            color="secondary"
                            disableElevation
                            onClick={() => setDialogOpen(true)}
                            size="small"
                            startIcon={ <DoneAllIcon fontSize="small" /> }
                            variant="contained">
                            Resolve request
                        </ActionButton> }
                </Stack>
            </ActiveCardSurface>

            { isPending &&
                <ResponsiveFormDialog
                    closeLabel="Cancel"
                    description={
                        'Only acknowledge requests that you’re able to attend to in the next ' +
                        'five minutes, otherwise let someone else deal with it.'
                    }
                    onClose={() => setDialogOpen(false)}
                    onSubmit={() => acknowledgeHelpRequest({
                        event: eventSlug,
                        requestId: request.id,
                    })}
                    open={dialogOpen}
                    submitLabel="On my way!"
                    title="Will you handle this request?" /> }

            { !isPending &&
                <ResponsiveFormDialog<{ reason: string }>
                    closeLabel="Cancel"
                    defaultValues={{ reason: '' }}
                    description={
                        'Only close requests that you have dealt with yourself, or have ' +
                        'discussed with the person who has. The reason will be recorded.'
                    }
                    onClose={() => setDialogOpen(false)}
                    onSubmit={data => closeHelpRequest({
                        event: eventSlug,
                        reason: (data.reason ?? '').trim(),
                        requestId: request.id,
                    })}
                    open={dialogOpen}
                    submitLabel="Resolve request"
                    title="Resolve help request">
                    <TextFieldElement
                        autoFocus
                        fullWidth
                        label="What happened?"
                        minRows={3}
                        multiline
                        name="reason"
                        required
                        size="small" />
                </ResponsiveFormDialog> }
        </>
    );
}

const ActiveCardSurface = styled(Box, {
    shouldForwardProp: prop => prop !== 'highlighted' && prop !== 'pending',
})<{ highlighted: boolean; pending: boolean }>(({ highlighted, pending, theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: pending
            ? mixColor(palette.error.main, 16, palette.m3.sheet)
            : palette.background.paper,
        border: `1px solid ${pending ? mixColor(palette.error.main, 32) : palette.divider}`,
        borderRadius: kCardBorderRadiusPx,
        outline: highlighted ? `2px solid ${palette.primary.main}` : undefined,
        outlineOffset: highlighted ? 1 : undefined,
        padding: theme.spacing(1.5),
    };
});

const StatusPill = styled('span', {
    shouldForwardProp: prop => prop !== 'pending',
})<{ pending: boolean }>(({ pending, theme }) => {
    const palette = (theme.vars || theme).palette;
    const tone = pending ? palette.error.main : palette.warning.main;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(tone, 16),
        borderRadius: kPillBorderRadius,
        color: tone,
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: '0.6875rem',
        fontWeight: 600,
        lineHeight: 1.4,
        padding: theme.spacing(0.25, 1),
        whiteSpace: 'nowrap',
    };
});

const ActionButton = styled(Button)(({ theme }) => ({
    borderRadius: kPillBorderRadius,
    flexShrink: 0,
    paddingLeft: theme.spacing(1.75),
    paddingRight: theme.spacing(1.75),
    textTransform: 'none',
}));
