// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { parseAsString, useQueryState } from 'nuqs';

import Stack from '@mui/material/Stack';

import type { DutyBookIncident, DutyBookTeam } from './DutyBook';
import { DutyBookIncidentRow } from './DutyBookIncidentRow';
import { GroupedExpandableFeed, groupScheduleEntries } from '../components/GroupedExpandableFeed';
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
    const activeTeamSlug = showTeams && teamParam && teams.some(team => team.slug === teamParam)
        ? teamParam
        : null;

    const recordIncidentRead = useEffectEvent((incidentId: number) => {
        const incident = incidents.find(entry => entry.id === incidentId);
        if (!incident || incident.read || incident.redacted ||
            reportedReadRef.current.has(incidentId))
        {
            return;
        }

        reportedReadRef.current.add(incidentId);
        setSessionReadIds(previous => {
            const next = new Set(previous);
            next.add(incidentId);
            return next;
        });

        void markIncidentAsRead({ event: eventSlug, id: incidentId }).catch(error => {
            console.error('Unable to record Duty Book read receipt:', error);
        });
    });

    useEffect(() => {
        if (!activeIncidentId)
            return;

        const parsedId = Number(activeIncidentId);
        if (Number.isInteger(parsedId) && parsedId > 0)
            recordIncidentRead(parsedId);
    }, [ activeIncidentId ]);

    const filteredIncidents = activeTeamSlug
        ? incidents.filter(incident => incident.teamSlug === activeTeamSlug)
        : incidents;

    const days = groupScheduleEntries(
        filteredIncidents,
        incident => ({ key: incident.dateKey, label: incident.dayLabel }));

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

            <GroupedExpandableFeed
                emptyDescription="Perhaps everything is going to plan this year?"
                emptyTitle="No incidents reported yet"
                groups={days}
                queryParam="incident"
                renderItem={incident => (
                    <DutyBookIncidentRow
                        key={incident.id}
                        incident={incident}
                        showTeam={showTeams}
                        visuallyUnread={
                            !incident.read &&
                            (!sessionReadIds.has(incident.id) ||
                                expandedIncidentId === incident.id)
                        } />
                )} />
        </Stack>
    );
}
