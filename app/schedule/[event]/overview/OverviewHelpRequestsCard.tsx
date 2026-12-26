// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Card from '@mui/material/Card';
import NotListedLocationOutlinedIcon from '@mui/icons-material/NotListedLocationOutlined';

import type { PendingHelpRequestSummary } from '../help-requests/HelpRequests';
import { Badge } from '../components/Badge';
import { IconBadge } from '../components/IconBadge';
import { InteractiveSurface } from '../components/InteractiveSurface';
import { OverviewHeroRow } from './OverviewCardFooterContent';
import { formatShortRelativeTime } from '../lib/format';
import { getSchedulePath } from '../lib/navigationTypes';

interface OverviewHelpRequestsCardProps {
    eventSlug: string;
    nowMs: number;
    requests: readonly PendingHelpRequestSummary[];
}

/**
 * Compact error-tinted overview alert card displayed when one or more volunteering display help
 * requests are awaiting acknowledgement.
 */
export function OverviewHelpRequestsCard(props: OverviewHelpRequestsCardProps) {
    const { eventSlug, nowMs, requests } = props;
    const latest = requests[0];
    const single = requests.length === 1;
    const href = getSchedulePath(
        eventSlug, single ? `/help-requests?request=${latest.id}` : '/help-requests');

    return (
        <Card sx={{ bgcolor: 'm3.errorCard' }}>
            <InteractiveSurface href={href} sx={{ px: 1.5, py: 1.25 }}>
                <OverviewHeroRow
                    chevronColor="error.main"
                    label="Help request"
                    labelColor="error"
                    leading={
                        <Badge animation="pulse" severity="error" surface="errorCard" variant="dot">
                            <IconBadge size="sm" tone="error">
                                <NotListedLocationOutlinedIcon fontSize="small" />
                            </IconBadge>
                        </Badge>
                    }
                    subtitle={single
                        ? 'Volunteering display'
                        : requests.map(request =>
                            `${request.display} (${request.targetLabel})`).join(' · ')}
                    timing={formatShortRelativeTime(latest.receivedMs, nowMs)}
                    title={single
                        ? `${latest.display} asks for ${latest.targetLabel}`
                        : `${requests.length} help requests waiting`} />
            </InteractiveSurface>
        </Card>
    );
}
