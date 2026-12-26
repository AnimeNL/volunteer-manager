// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';
import { parseAsString, useQueryState } from 'nuqs';

import { TextFieldElement } from 'react-hook-form-mui';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import DirectionsRunOutlinedIcon from '@mui/icons-material/DirectionsRunOutlined';
import Divider from '@mui/material/Divider';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import Stack from '@mui/material/Stack';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { DisplayHelpRequestTarget } from '@lib/database';
import type { HelpRequestEntry } from './HelpRequests';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandableDetailCard } from '../components/ExpandableDetailCard';
import { ExpandableScheduleGroup, ExpandableScheduleRow }
    from '../components/ExpandableScheduleRow';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { ScheduleSection } from '../components/ScheduleSection';
import { StatusIcon } from '../components/ScheduleRowPrimitives';
import { TeamChip } from '../components/ScheduleChips';
import { useScheduleToast } from '../components/ScheduleToastProvider';
import { useScrollIntoViewOnExpand } from '../lib/useScrollIntoViewOnExpand';

import { kCardBorderRadiusPx } from '../Constants';

import { updateHelpRequest } from './HelpRequestActions';

/**
 * Props accepted by `<HelpRequestsFeed>`.
 */
interface HelpRequestsFeedProps {
    active: readonly HelpRequestEntry[];
    closed: readonly HelpRequestEntry[];
    eventSlug: string;
}

const kTargetChipColours: Record<DisplayHelpRequestTarget, { dark: string; light: string }> = {
    Crew: { dark: '#c9a792', light: '#5d4037' },
    Nardo: { dark: '#d9b87c', light: '#8c5a12' },
    Stewards: { dark: '#8ab4f8', light: '#303f9f' },
};

/**
 * Compact tonal pill identifying the target team for a display help request.
 */
function TargetPill(props: { target: DisplayHelpRequestTarget }) {
    const { dark, light } = kTargetChipColours[props.target];
    const label = props.target === 'Nardo' ? 'Advice' : props.target;

    return <TeamChip colour={light} colourDark={dark} label={label} />;
}

/**
 * Immediately actionable triage card for an active (pending or acknowledged) help request.
 */
function ActiveHelpRequestCard(props: {
    eventSlug: string;
    highlighted: boolean;
    request: HelpRequestEntry;
}) {
    const { eventSlug, highlighted, request } = props;

    const { showToast } = useScheduleToast();
    const [ dialog, setDialog ] = useState<{ mode: 'acknowledge' | 'close'; open: boolean }>({
        mode: request.status === 'pending' ? 'acknowledge' : 'close',
        open: false,
    });
    const { elementRef } = useScrollIntoViewOnExpand<HTMLDivElement>(highlighted);

    const isPending = request.status === 'pending';
    const isAcknowledgeDialog = dialog.mode === 'acknowledge';
    const statusLabel = isPending ? 'Needs response' : 'On the way';
    const summary = isPending
        ? `Waiting for a response · ${request.receivedFull}`
        : `${request.acknowledgedBy} is on their way · ` +
            `${request.acknowledgedTime} (+${request.acknowledgedDiff})`;

    let dialogDescription: string;
    if (isAcknowledgeDialog) {
        dialogDescription =
            'Only claim this if you can get there within five minutes. Otherwise, let ' +
            'someone closer step in.';
    } else if (isPending) {
        dialogDescription =
            'Already handled this in person? Closing it marks the request acknowledged and ' +
            'resolved in one step.';
    } else {
        dialogDescription =
            'Only close requests you’ve handled yourself (or checked with the person who ' +
            'did). Your note gets logged for posterity.';
    }

    const dialogTitle = isAcknowledgeDialog ? 'Taking this one?' : 'Resolve help request';
    const submitLabel = isAcknowledgeDialog ? 'On my way!' : 'Resolve';

    async function handleSubmit(data: { reason?: string }) {
        const response = await updateHelpRequest(
            isAcknowledgeDialog
                ? { event: eventSlug, mutation: 'acknowledge', requestId: request.id }
                : {
                    event: eventSlug,
                    mutation: 'close',
                    reason: data.reason ?? '',
                    requestId: request.id,
                });

        if (response.success) {
            showToast({
                durationMs: 2500,
                key: `help-request-${request.id}`,
                message: isAcknowledgeDialog
                    ? 'Marked as on the way'
                    : 'Help request resolved',
                tone: 'success',
            });
        }

        return response;
    }

    return (
        <>
            <ActiveCardSurface highlighted={highlighted} pending={isPending} ref={elementRef}>
                <Stack direction="row" spacing={1} useFlexGap sx={{
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                }}>
                    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                        <Stack direction="row" spacing={1} useFlexGap sx={{
                            alignItems: 'center',
                            flexWrap: 'wrap',
                        }}>
                            <TargetPill target={request.target} />
                            <Typography variant="subtitle2" noWrap>
                                {request.display}
                            </Typography>
                        </Stack>
                        <Typography color="textSecondary" sx={{ mt: 0.75 }} variant="body2">
                            {summary}
                        </Typography>
                    </Box>

                    <Chip
                        color={isPending ? 'error' : 'warning'}
                        label={statusLabel}
                        variant="tonal" />
                </Stack>

                <Divider sx={{ my: 1.25 }} />

                <Stack direction="row" spacing={1} useFlexGap sx={{
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                }}>
                    <Typography color="textSecondary" variant="caption">
                        Requested {request.receivedTime}
                    </Typography>

                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
                        { isPending &&
                            <Button
                                color="secondary"
                                onClick={() => setDialog({ mode: 'close', open: true })}
                                size="small"
                                variant="contained">
                                Resolve
                            </Button> }
                        <Button
                            color={isPending ? 'primary' : 'secondary'}
                            onClick={() =>
                                setDialog({ mode: isPending ? 'acknowledge' : 'close', open: true })
                            }
                            size="small"
                            startIcon={
                                isPending
                                    ? <DirectionsRunOutlinedIcon fontSize="small" />
                                    : <DoneAllIcon fontSize="small" />
                            }
                            sx={{ flexShrink: 0, px: 1.75 }}
                            variant="contained">
                            {isPending ? 'On my way!' : 'Resolve request'}
                        </Button>
                    </Stack>
                </Stack>
            </ActiveCardSurface>

            <ResponsiveFormDialog<{ reason?: string }>
                closeLabel="Cancel"
                defaultValues={{ reason: '' }}
                description={dialogDescription}
                onClose={() => setDialog(current => ({ ...current, open: false }))}
                onSubmit={handleSubmit}
                open={dialog.open}
                submitLabel={submitLabel}
                title={dialogTitle}>
                { !isAcknowledgeDialog &&
                    <TextFieldElement
                        autoFocus
                        fullWidth
                        label="What happened?"
                        minRows={3}
                        multiline
                        name="reason"
                        required
                        size="small" /> }
            </ResponsiveFormDialog>
        </>
    );
}

function getResponseToneColor(
    tone: HelpRequestEntry['acknowledgedTone'],
): 'error' | 'textSecondary' | 'warning' {
    if (tone === 'error')
        return 'error';
    if (tone === 'warning')
        return 'warning';
    return 'textSecondary';
}

/**
 * Renders the lifecycle summary inside an expanded closed help request row, collapsing 1-step
 * direct resolutions into a single concise line.
 */
function ClosedHelpRequestDetails(props: { request: HelpRequestEntry }) {
    const { request } = props;
    const isDirectClose = Boolean(
        request.directClose && request.closedBy && request.closedFull);

    return (
        <ExpandableDetailCard spacing={0.75}>
            <Typography variant="body2">
                Requested on {request.receivedFull}
            </Typography>

            { isDirectClose &&
                <Typography variant="body2">
                    Resolved directly by {request.closedBy} on {request.closedFull} (
                    <Typography
                        component="span"
                        color={getResponseToneColor(request.closedTone)}
                        variant="body2">
                        +{request.closedDiff}
                    </Typography>
                    ): “<em>{request.closedReason || 'no reason'}</em>”
                </Typography> }

            { !isDirectClose && !!request.acknowledgedBy && !!request.acknowledgedFull &&
                <Typography variant="body2">
                    Acknowledged by {request.acknowledgedBy} on {request.acknowledgedFull} (
                    <Typography
                        component="span"
                        color={getResponseToneColor(request.acknowledgedTone)}
                        variant="body2">
                        +{request.acknowledgedDiff}
                    </Typography>)
                </Typography> }

            { !isDirectClose && !!request.closedBy && !!request.closedFull &&
                <Typography variant="body2">
                    Closed by {request.closedBy} on {request.closedFull} (
                    <Typography
                        component="span"
                        color={getResponseToneColor(request.closedTone)}
                        variant="body2">
                        +{request.closedDiff}
                    </Typography>
                    ): “<em>{request.closedReason || 'no reason'}</em>”
                </Typography> }
        </ExpandableDetailCard>
    );
}

/**
 * Unified Help requests feed rendering immediately actionable triage cards for active requests and
 * a collapsible segmented history list for closed requests.
 */
export function HelpRequestsFeed(props: HelpRequestsFeedProps) {
    const { active, closed, eventSlug } = props;
    const [ selectedRequest ] = useQueryState('request', parseAsString);

    if (!active.length && !closed.length) {
        return (
            <EmptyStateCard
                description="Help requests from our volunteering displays will appear here."
                icon={ <TaskAltIcon fontSize="large" /> }
                title="Nobody has requested help yet!" />
        );
    }

    return (
        <Stack spacing={2} useFlexGap>
            { active.length > 0 &&
                <Stack spacing={1.25} useFlexGap>
                    <Typography
                        color="textSecondary"
                        component="h2"
                        sx={{ mb: -0.5, px: 0.5 }}
                        variant="overline">
                        Active requests · {active.length}
                    </Typography>
                    { active.map(request => (
                        <ActiveHelpRequestCard
                            key={request.id}
                            eventSlug={eventSlug}
                            highlighted={selectedRequest === `${request.id}`}
                            request={request} />
                    )) }
                </Stack> }

            { closed.length > 0 &&
                <ExpandableScheduleGroup queryParam="request">
                    <ScheduleSection
                        muted
                        title={`Closed requests · ${closed.length}`}
                        variant="segmented">
                        { closed.map(request => (
                            <ExpandableScheduleRow
                                key={request.id}
                                highlightOnExpand={false}
                                leading={ <TargetPill target={request.target} /> }
                                queryValue={`${request.id}`}
                                title={request.display}
                                trailing={request.displayTime}
                                trailingAdornment={
                                    <StatusIcon
                                        icon={ <TaskAltIcon fontSize="inherit" /> }
                                        title={`${request.closedBy} dealt with the request`}
                                        tone="success" />
                                }>
                                <ClosedHelpRequestDetails request={request} />
                            </ExpandableScheduleRow>
                        )) }
                    </ScheduleSection>
                </ExpandableScheduleGroup> }
        </Stack>
    );
}

const ActiveCardSurface = styled(Box, {
    shouldForwardProp: prop => prop !== 'highlighted' && prop !== 'pending',
})<{ highlighted: boolean; pending: boolean }>(({ highlighted, pending, theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: pending ? palette.m3.errorCard : palette.background.paper,
        borderRadius: kCardBorderRadiusPx,
        outline: highlighted ? `2px solid ${palette.primary.main}` : undefined,
        outlineOffset: highlighted ? 1 : undefined,
        padding: theme.spacing(1.5),
    };
});
