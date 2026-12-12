// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { parseAsString, useQueryState } from 'nuqs';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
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

import type { DutyBookIncident, DutyBookTeam } from './dutyBookData';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandableScheduleGroup, ExpandableScheduleRow } from '../components/ExpandableScheduleRow';
import { ScheduleListRow } from '../components/ScheduleList';
import { ScheduleSection } from '../components/ScheduleSection';
import { StatusIcon } from '../components/ScheduleRowPrimitives';
import { TeamDot } from '../components/TeamDot';
import { cardHoverSurface } from '../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx, kPillBorderRadius } from '../Constants';

import { markIncidentAsRead } from './DutyBookActions';

/**
 * Message displayed inside an expanded incident while its AI summary is still being generated.
 */
const kSummaryPendingMessage =
    'We’re still writing a brief summary of this incident, stay tuned…';

/**
 * Props accepted by `<DutyBookList>`.
 */
interface DutyBookListProps {
    eventSlug: string;
    incidents: readonly DutyBookIncident[];
    teams: readonly DutyBookTeam[];
}

interface DutyBookDayGroup {
    dateKey: string;
    incidents: DutyBookIncident[];
    label: string;
}

/**
 * Groups incidents by logical festival day, preserving the input descending chronological order.
 */
function groupIncidentsByDay(incidents: readonly DutyBookIncident[]): DutyBookDayGroup[] {
    const days: DutyBookDayGroup[] = [];
    const byKey = new Map<string, DutyBookDayGroup>();

    for (const incident of incidents) {
        let group = byKey.get(incident.dateKey);
        if (!group) {
            group = {
                dateKey: incident.dateKey,
                incidents: [],
                label: incident.dayLabel,
            };
            byKey.set(incident.dateKey, group);
            days.push(group);
        }

        group.incidents.push(incident);
    }

    return days;
}

/**
 * Renders the sunken E2a detail card inside an expanded Duty Book row.
 */
function DutyBookIncidentDetails(props: {
    incident: DutyBookIncident;
    showTeam: boolean;
}) {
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
 * Singular day-grouped Duty Book feed with optional team filter chips, URL-synced expansion, and
 * unread-until-collapsed visual state tracking.
 */
export function DutyBookList(props: DutyBookListProps) {
    const { eventSlug, incidents, teams } = props;

    const [ activeIncidentId, setActiveIncidentId ] = useQueryState('incident', parseAsString);
    const [ teamParam, setTeamParam ] = useQueryState('team', parseAsString);

    const [ sessionReadIds, setSessionReadIds ] = useState<ReadonlySet<number>>(() => new Set());
    const reportedReadRef = useRef<Set<number>>(new Set());

    const showTeams = teams.length > 1;
    const activeTeamSlug = useMemo(() => {
        if (!showTeams || !teamParam)
            return null;

        return teams.some(team => team.slug === teamParam) ? teamParam : null;
    }, [ showTeams, teamParam, teams ]);

    const incidentsById = useMemo(
        () => new Map(incidents.map(incident => [ incident.id, incident ])),
        [ incidents ]);

    const recordIncidentRead = useCallback((incidentId: number) => {
        const incident = incidentsById.get(incidentId);
        if (!incident || incident.read || incident.redacted)
            return;

        if (reportedReadRef.current.has(incidentId))
            return;

        reportedReadRef.current.add(incidentId);
        setSessionReadIds(previous => {
            const next = new Set(previous);
            next.add(incidentId);
            return next;
        });

        void markIncidentAsRead({ event: eventSlug, id: incidentId }).catch(error => {
            console.error('Unable to record Duty Book read receipt:', error);
        });
    }, [ eventSlug, incidentsById ]);

    useEffect(() => {
        if (!activeIncidentId)
            return;

        const parsedId = Number(activeIncidentId);
        if (Number.isInteger(parsedId) && parsedId > 0)
            recordIncidentRead(parsedId);
    }, [ activeIncidentId, recordIncidentRead ]);

    const handleActiveChange = useCallback((nextValue: string | null) => {
        if (nextValue) {
            const parsedId = Number(nextValue);
            if (Number.isInteger(parsedId) && parsedId > 0)
                recordIncidentRead(parsedId);
        }

        void setActiveIncidentId(nextValue);
    }, [ recordIncidentRead, setActiveIncidentId ]);

    const filteredIncidents = useMemo(() => {
        if (!activeTeamSlug)
            return incidents;

        return incidents.filter(incident => incident.teamSlug === activeTeamSlug);
    }, [ activeTeamSlug, incidents ]);

    const days = useMemo(
        () => groupIncidentsByDay(filteredIncidents),
        [ filteredIncidents ]);

    const expandedIncidentId = activeIncidentId ? Number(activeIncidentId) : undefined;

    return (
        <Stack spacing={1.5} useFlexGap>
            { showTeams &&
                <FilterStrip direction="row" spacing={0.75}>
                    <TeamFilterChip
                        active={activeTeamSlug === null}
                        aria-pressed={activeTeamSlug === null}
                        onClick={() => void setTeamParam(null)}>
                        All teams
                    </TeamFilterChip>
                    { teams.map(team => {
                        const active = activeTeamSlug === team.slug;
                        return (
                            <TeamFilterChip
                                key={team.slug}
                                active={active}
                                aria-pressed={active}
                                onClick={() => void setTeamParam(active ? null : team.slug)}>
                                <TeamDot color={team.colour} size={8} />
                                <span>{team.name}</span>
                            </TeamFilterChip>
                        );
                    }) }
                </FilterStrip> }

            { !days.length &&
                <EmptyStateCard
                    description="Perhaps everything is actually going according to plan this year?"
                    title="No incidents have been reported yet" /> }

            { days.length > 0 &&
                <ExpandableScheduleGroup onChange={handleActiveChange} value={activeIncidentId}>
                    { days.map(day => (
                        <ScheduleSection key={day.dateKey} title={day.label} variant="segmented">
                            { day.incidents.map(incident => {
                                if (incident.redacted) {
                                    return (
                                        <ScheduleListRow
                                            key={incident.id}
                                            leading={
                                                <LockOutlinedIcon
                                                    fontSize="small"
                                                    sx={{ color: 'text.disabled' }} />
                                            }
                                            striped
                                            title={
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        color: 'text.disabled',
                                                        fontStyle: 'italic',
                                                    }}>
                                                    The details of this incident have been hidden
                                                </Box>
                                            }
                                            trailing={incident.time} />
                                    );
                                }

                                const isExpanded = expandedIncidentId === incident.id;
                                const visuallyUnread =
                                    !incident.read &&
                                    (!sessionReadIds.has(incident.id) || isExpanded);

                                return (
                                    <ExpandableScheduleRow
                                        key={incident.id}
                                        highlightOnExpand={false}
                                        leading={
                                            showTeams
                                                ? <TeamDot color={incident.teamColour} size={8} />
                                                : undefined
                                        }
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
                                                        icon={
                                                            <VisibilityOffOutlinedIcon
                                                                fontSize="inherit" />
                                                        }
                                                        title="Hidden incident"
                                                        tone="warning" />
                                                )
                                                : undefined
                                        }>
                                        <DutyBookIncidentDetails
                                            incident={incident}
                                            showTeam={showTeams} />
                                    </ExpandableScheduleRow>
                                );
                            }) }
                        </ScheduleSection>
                    )) }
                </ExpandableScheduleGroup> }
        </Stack>
    );
}

const FilterStrip = styled(Stack)({
    alignItems: 'center',
    overflowX: 'auto',
    paddingBottom: 2,
});

export const TeamFilterChip = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'active' && prop !== 'surface',
})<{ active: boolean; surface?: 'dialog' | 'sheet' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        ...theme.typography.caption,
        alignItems: 'center',
        backgroundColor: palette.background.paper,
        borderRadius: kPillBorderRadius,
        color: palette.text.secondary,
        display: 'inline-flex',
        flexShrink: 0,
        fontWeight: 600,
        gap: theme.spacing(0.75),
        height: 28,
        paddingLeft: theme.spacing(1.5),
        paddingRight: theme.spacing(1.5),
        transition: theme.transitions.create([ 'background-color', 'color' ], {
            duration: theme.transitions.duration.shorter,
        }),
        whiteSpace: 'nowrap',

        '&:hover': {
            backgroundColor: cardHoverSurface(theme),
        },

        variants: [
            {
                props: { surface: 'dialog' },
                style: {
                    backgroundColor: palette.m3.sheet,
                },
            },
            {
                props: { active: true },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                    '&:hover': {
                        backgroundColor: palette.secondary.main,
                    },
                },
            },
        ],
    };
});

const DetailCard = styled(Stack)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.sheet,
    borderRadius: kIconBadgeSmBorderRadiusPx,
    padding: theme.spacing(1.25, 1.5),
}));

const BylineRow = styled(Box)(({ theme }) => ({
    alignItems: 'baseline',
    columnGap: theme.spacing(0.75),
    display: 'flex',
    flexWrap: 'wrap',
    minWidth: 0,
}));
