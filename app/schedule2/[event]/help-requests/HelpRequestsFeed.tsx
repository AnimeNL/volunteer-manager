// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';
import { parseAsString, useQueryState } from 'nuqs';

import { TextFieldElement } from '@components/proxy/react-hook-form-mui';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import DirectionsRunOutlinedIcon from '@mui/icons-material/DirectionsRunOutlined';
import Divider from '@mui/material/Divider';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import Stack from '@mui/material/Stack';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { DisplayHelpRequestTarget } from '@lib/database/Types';
import type { HelpRequestEntry } from './helpRequestData';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandableDetailCard } from '../components/ExpandableDetailCard';
import { ExpandableScheduleGroup, ExpandableScheduleRow }
    from '../components/ExpandableScheduleRow';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { ScheduleSection } from '../components/ScheduleSection';
import { StatusIcon } from '../components/ScheduleRowPrimitives';
import { mixColor } from '../lib/scheduleStyles';
import { useScrollIntoViewOnExpand } from '../lib/useScrollIntoViewOnExpand';

import { kCardBorderRadiusPx, kPillBorderRadius } from '../Constants';
import { kDisplayHelpRequestTarget } from '@lib/database/Types';
import { kHelpRequestColours } from '@app/admin/organisation/displays/requests/HelpRequestColours';

import { updateHelpRequest } from './HelpRequestActions';

/**
 * Props accepted by `<HelpRequestsFeed>`.
 */
interface HelpRequestsFeedProps {
    active: readonly HelpRequestEntry[];
    closed: readonly HelpRequestEntry[];
    eventSlug: string;
}

/**
 * Compact colour-coded pill identifying the target team for a display help request.
 */
function TargetPill(props: { target: DisplayHelpRequestTarget }) {
    const [ foreground, background ] = kHelpRequestColours[props.target];
    const label = props.target === kDisplayHelpRequestTarget.Nardo ? 'Advice' : props.target;

    return <Pill sx={{ backgroundColor: background, color: foreground }}>{label}</Pill>;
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

    const [ dialogOpen, setDialogOpen ] = useState(false);
    const { elementRef } = useScrollIntoViewOnExpand<HTMLDivElement>(highlighted);

    const isPending = request.status === 'pending';
    const config = isPending
        ? {
            buttonColor: 'primary' as const,
            buttonIcon: <DirectionsRunOutlinedIcon fontSize="small" />,
            buttonLabel: 'On my way!',
            dialogDescription:
                'Only acknowledge requests that you’re able to attend to in the next five ' +
                'minutes, otherwise let someone else deal with it.',
            dialogTitle: 'Will you handle this request?',
            statusLabel: 'Needs response',
            summary: `Waiting for a response · ${request.receivedFull}`,
        }
        : {
            buttonColor: 'secondary' as const,
            buttonIcon: <DoneAllIcon fontSize="small" />,
            buttonLabel: 'Resolve request',
            dialogDescription:
                'Only close requests that you have dealt with yourself, or have discussed ' +
                'with the person who has. The reason will be recorded.',
            dialogTitle: 'Resolve help request',
            statusLabel: 'On the way',
            summary:
                `${request.acknowledgedBy} is on their way · ` +
                `${request.acknowledgedTime} (+${request.acknowledgedDiff})`,
        };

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
                            {config.summary}
                        </Typography>
                    </Box>

                    <StatusPill pending={isPending}>{config.statusLabel}</StatusPill>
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

                    <Button
                        color={config.buttonColor}
                        disableElevation
                        onClick={() => setDialogOpen(true)}
                        size="small"
                        startIcon={config.buttonIcon}
                        sx={{
                            borderRadius: kPillBorderRadius,
                            flexShrink: 0,
                            px: 1.75,
                            textTransform: 'none',
                        }}
                        variant="contained">
                        {config.buttonLabel}
                    </Button>
                </Stack>
            </ActiveCardSurface>

            <ResponsiveFormDialog<{ reason?: string }>
                closeLabel="Cancel"
                defaultValues={{ reason: '' }}
                description={config.dialogDescription}
                onClose={() => setDialogOpen(false)}
                onSubmit={data => updateHelpRequest(
                    isPending
                        ? { event: eventSlug, mutation: 'acknowledge', requestId: request.id }
                        : {
                            event: eventSlug,
                            mutation: 'close',
                            reason: data.reason ?? '',
                            requestId: request.id,
                        })}
                open={dialogOpen}
                submitLabel={config.buttonLabel}
                title={config.dialogTitle}>
                { !isPending &&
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

/**
 * Renders the 3-step lifecycle summary inside an expanded closed help request row.
 */
function ClosedHelpRequestDetails(props: { request: HelpRequestEntry }) {
    const { request } = props;

    return (
        <ExpandableDetailCard spacing={0.75}>
            <Typography variant="body2">
                Requested on {request.receivedFull}
            </Typography>

            { !!request.acknowledgedBy && !!request.acknowledgedFull &&
                <Typography variant="body2">
                    Acknowledged by {request.acknowledgedBy} on {request.acknowledgedFull} (
                    <Typography component="span" color="error" variant="body2">
                        +{request.acknowledgedDiff}
                    </Typography>)
                </Typography> }

            { !!request.closedBy && !!request.closedFull &&
                <Typography variant="body2">
                    Closed by {request.closedBy} on {request.closedFull} (
                    <Typography component="span" color="error" variant="body2">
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
                title="Nobody has requested help yet!" />
        );
    }

    return (
        <Stack spacing={2} useFlexGap>
            { active.length > 0 &&
                <Stack spacing={0.75} useFlexGap>
                    <Typography
                        color="textSecondary"
                        component="h2"
                        sx={{ px: 0.5 }}
                        variant="overline">
                        Active requests ({active.length})
                    </Typography>
                    <Stack spacing={1.25} useFlexGap>
                        { active.map(request => (
                            <ActiveHelpRequestCard
                                key={request.id}
                                eventSlug={eventSlug}
                                highlighted={selectedRequest === `${request.id}`}
                                request={request} />
                        )) }
                    </Stack>
                </Stack> }

            { closed.length > 0 &&
                <ExpandableScheduleGroup queryParam="request">
                    <ScheduleSection
                        muted
                        title={`Closed requests (${closed.length})`}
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

const Pill = styled('span')(({ theme }) => ({
    alignItems: 'center',
    borderRadius: kPillBorderRadius,
    display: 'inline-flex',
    flexShrink: 0,
    fontSize: '0.6875rem',
    fontWeight: 600,
    lineHeight: 1.4,
    padding: theme.spacing(0.25, 1),
    whiteSpace: 'nowrap',
}));

const StatusPill = styled(Pill, {
    shouldForwardProp: prop => prop !== 'pending',
})<{ pending: boolean }>(({ pending, theme }) => {
    const palette = (theme.vars || theme).palette;
    const tone = pending ? palette.error.main : palette.warning.main;

    return {
        backgroundColor: mixColor(tone, 16),
        color: tone,
    };
});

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
