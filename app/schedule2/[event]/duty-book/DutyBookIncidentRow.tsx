// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';

import Box from '@mui/material/Box';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import IconButton from '@mui/material/IconButton';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import MuiLink from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { styled } from '@mui/material/styles';

import type { DutyBookIncident } from './dutyBookData';
import { ExpandableScheduleRow } from '../components/ExpandableScheduleRow';
import { ScheduleListRow } from '../components/ScheduleList';
import { StatusIcon } from '../components/ScheduleRowPrimitives';
import { TeamDot } from '../components/TeamDot';

import { kCardBorderRadiusPx } from '../Constants';

/**
 * Message displayed inside an expanded incident while its AI summary is still being generated.
 */
const kSummaryPendingMessage =
    'We’re still writing a brief summary of this incident, stay tuned…';

/**
 * Renders the sunken detail card inside an expanded Duty Book row.
 */
function DutyBookIncidentDetails(props: { incident: DutyBookIncident; showTeam: boolean }) {
    const { incident, showTeam } = props;

    return (
        <Box sx={{ pb: 1.5, px: 1.5 }}>
            <DetailCard spacing={0.5} useFlexGap>
                <Stack direction="row" spacing={1} useFlexGap sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minWidth: 0,
                }}>
                    <BylineRow>
                        { !!incident.authorHref &&
                            <MuiLink
                                component={Link}
                                href={incident.authorHref}
                                underline="hover"
                                variant="subtitle2">
                                {incident.authorName}
                            </MuiLink> }
                        { !incident.authorHref &&
                            <Typography variant="subtitle2">
                                {incident.authorName}
                            </Typography> }
                        { showTeam &&
                            <>
                                <Typography color="textDisabled" variant="caption">·</Typography>
                                <Typography color="textSecondary" variant="overline">
                                    {incident.teamName}
                                </Typography>
                            </> }
                        { incident.hidden &&
                            <>
                                <Typography color="textDisabled" variant="caption">·</Typography>
                                <Typography color="warning" variant="overline">
                                    Hidden
                                </Typography>
                            </> }
                    </BylineRow>
                    { !!incident.adminHref &&
                        <Tooltip title="Edit in admin">
                            {/* Negative margins are intentional so the 30px IconButton does not
                                inflate the ~19px byline row vertically or inset the icon. */}
                            <IconButton
                                aria-label="Edit incident in admin"
                                color="primary"
                                component={Link}
                                href={incident.adminHref}
                                size="small"
                                sx={{ flexShrink: 0, mr: -0.75, my: -0.75 }}>
                                <EditOutlinedIcon fontSize="small" />
                            </IconButton>
                        </Tooltip> }
                </Stack>

                { !incident.summary &&
                    <Typography
                        color="textSecondary"
                        sx={{ fontStyle: 'italic' }}
                        variant="caption">
                        {kSummaryPendingMessage}
                    </Typography> }
                { !!incident.summary &&
                    <Typography
                        color="textSecondary"
                        sx={{ display: { xs: 'block', md: 'none' }, fontStyle: 'italic' }}
                        variant="caption">
                        {incident.summary}
                    </Typography> }

                <Typography sx={{ whiteSpace: 'pre-line' }} variant="body2">
                    {incident.text}
                </Typography>

                { incident.isSelf &&
                    <Stack direction="row" spacing={0.75} useFlexGap sx={{
                        alignItems: 'center',
                        color: 'text.secondary',
                        pt: 0.25,
                        typography: 'caption',
                    }}>
                        <InfoOutlinedIcon
                            fontSize="inherit"
                            sx={{ color: 'info.main', flexShrink: 0 }} />
                        <Typography color="inherit" sx={{ fontStyle: 'italic' }} variant="caption">
                            Talk to a Senior Steward if you’d like to make changes.
                        </Typography>
                    </Stack> }
            </DetailCard>
        </Box>
    );
}

/**
 * Props accepted by `<DutyBookIncidentRow>`.
 */
interface DutyBookIncidentRowProps {
    incident: DutyBookIncident;
    showTeam: boolean;
    visuallyUnread: boolean;
}

/**
 * Renders a single Duty Book incident row, either as a redacted static placeholder or an
 * expandable incident card with full details.
 */
export function DutyBookIncidentRow(props: DutyBookIncidentRowProps) {
    const { incident, showTeam, visuallyUnread } = props;

    if (incident.redacted) {
        return (
            <ScheduleListRow
                leading={ <LockOutlinedIcon fontSize="small" sx={{ color: 'text.disabled' }} /> }
                striped
                title={
                    <Box component="span" sx={{ color: 'text.disabled', fontStyle: 'italic' }}>
                        The details of this incident have been hidden
                    </Box>
                }
                trailing={incident.time} />
        );
    }

    return (
        <ExpandableScheduleRow
            highlightOnExpand={false}
            leading={ showTeam ? <TeamDot color={incident.teamColour} size={8} /> : undefined }
            queryValue={`${incident.id}`}
            state={visuallyUnread ? 'active' : 'default'}
            striped={incident.hidden}
            title={
                incident.summary ?? (
                    <Skeleton
                        animation="wave"
                        sx={{ maxWidth: 240, width: '75%' }}
                        variant="text" />
                )
            }
            trailing={incident.time}
            trailingAdornment={
                incident.hidden
                    ? (
                        <StatusIcon
                            icon={ <VisibilityOffOutlinedIcon fontSize="inherit" /> }
                            title="Hidden incident"
                            tone="warning" />
                    )
                    : undefined
            }>
            <DutyBookIncidentDetails incident={incident} showTeam={showTeam} />
        </ExpandableScheduleRow>
    );
}

const DetailCard = styled(Stack)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.sheet,
    borderRadius: kCardBorderRadiusPx,
    // Tighter vertical padding is intentional to keep the byline flush with the card header.
    padding: theme.spacing(1.25, 1.5),
}));

const BylineRow = styled(Box)(({ theme }) => ({
    alignItems: 'baseline',
    columnGap: theme.spacing(0.75),
    display: 'flex',
    flexWrap: 'wrap',
    minWidth: 0,
}));
