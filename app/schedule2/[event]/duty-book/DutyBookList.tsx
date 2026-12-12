// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { parseAsString, useQueryState } from 'nuqs';

import Stack from '@mui/material/Stack';

import type { DutyBookIncident, DutyBookTeam } from './dutyBookData';
import { DutyBookIncidentRow } from './DutyBookIncidentRow';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandableScheduleGroup } from '../components/ExpandableScheduleRow';
import { ScheduleSection } from '../components/ScheduleSection';
import { TeamFilterChip } from './TeamFilterChip';

import { markIncidentAsRead } from './DutyBookActions';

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
 * Singular day-grouped Duty Book feed with optional team filter chips, URL-synced expansion, and
 * unread-until-collapsed visual state tracking.
 */
export function DutyBookList(props: DutyBookListProps) {
    const { eventSlug, incidents, teams } = props;

    const [ activeIncidentId ] = useQueryState('incident', parseAsString);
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
        if (!nextValue)
            return;

        const parsedId = Number(nextValue);
        if (Number.isInteger(parsedId) && parsedId > 0)
            recordIncidentRead(parsedId);
    }, [ recordIncidentRead ]);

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
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', overflowX: 'auto' }}>
                    <TeamFilterChip
                        active={activeTeamSlug === null}
                        label="All teams"
                        onClick={() => void setTeamParam(null)} />
                    { teams.map(team => {
                        const active = activeTeamSlug === team.slug;
                        return (
                            <TeamFilterChip
                                key={team.slug}
                                active={active}
                                colour={team.colour}
                                label={team.name}
                                onClick={() => void setTeamParam(active ? null : team.slug)} />
                        );
                    }) }
                </Stack> }

            { !days.length &&
                <EmptyStateCard
                    description="Perhaps everything is actually going according to plan this year?"
                    title="No incidents have been reported yet" /> }

            { days.length > 0 &&
                <ExpandableScheduleGroup onChange={handleActiveChange} queryParam="incident">
                    { days.map(day => (
                        <ScheduleSection key={day.dateKey} title={day.label} variant="segmented">
                            { day.incidents.map(incident => (
                                <DutyBookIncidentRow
                                    key={incident.id}
                                    incident={incident}
                                    showTeam={showTeams}
                                    visuallyUnread={
                                        !incident.read &&
                                        (!sessionReadIds.has(incident.id) ||
                                            expandedIncidentId === incident.id)
                                    } />
                            )) }
                        </ScheduleSection>
                    )) }
                </ExpandableScheduleGroup> }
        </Stack>
    );
}
