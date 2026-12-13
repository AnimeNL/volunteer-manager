// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { parseAsString, useQueryState } from 'nuqs';

import Stack from '@mui/material/Stack';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import Typography from '@mui/material/Typography';

import type { HelpRequestEntry } from './helpRequestData';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandableDetailCard } from '../components/ExpandableDetailCard';
import { ExpandableScheduleGroup, ExpandableScheduleRow }
    from '../components/ExpandableScheduleRow';
import { HelpRequestActiveCard } from './HelpRequestActiveCard';
import { HelpRequestTargetPill } from './HelpRequestTargetPill';
import { ScheduleSection } from '../components/ScheduleSection';
import { StatusIcon } from '../components/ScheduleRowPrimitives';

/**
 * Props accepted by `<HelpRequestsFeed>`.
 */
interface HelpRequestsFeedProps {
    active: readonly HelpRequestEntry[];
    closed: readonly HelpRequestEntry[];
    eventSlug: string;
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
                            <HelpRequestActiveCard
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
                                leading={
                                    <HelpRequestTargetPill
                                        label={request.targetLabel}
                                        target={request.target} />
                                }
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
