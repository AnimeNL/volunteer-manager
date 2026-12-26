// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import dynamic from 'next/dynamic';
import { parseAsString, useQueryState } from 'nuqs';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import AddIcon from '@mui/icons-material/Add';
import BookOutlinedIcon from '@mui/icons-material/BookOutlined';
import Stack from '@mui/material/Stack';

import type { DutyBookIncident, DutyBookTeam } from './DutyBook';
import { DutyBookIncidentRow } from './DutyBookIncidentRow';
import { FilterChip } from '../components/ScheduleChips';
import { GroupedExpandableFeed, groupScheduleEntries } from '../components/GroupedExpandableFeed';
import { Header } from '../components/Header';
import { HeaderActionButton } from '../components/ActionPillButton';
import { Page } from '../components/Page';
import { pluralize } from '../lib/format';

import { markIncidentAsRead } from './DutyBookActions';

const ReportIncidentDialog = dynamic(
    () => import('./ReportIncidentDialog').then(m => m.ReportIncidentDialog),
    { ssr: false },
);

/**
 * Header CTA trigger that lazily loads `<ReportIncidentDialog>` when first opened.
 */
function ReportIncidentButton(props: {
    defaultTeamSlug: string;
    eventSlug: string;
    teams: readonly DutyBookTeam[];
}) {
    const [ hasOpened, setHasOpened ] = useState(false);
    const [ open, setOpen ] = useState(false);

    return (
        <>
            <HeaderActionButton
                icon={ <AddIcon fontSize="small" /> }
                label="Report incident"
                onClick={() => {
                    setHasOpened(true);
                    setOpen(true);
                }} />

            { hasOpened &&
                <ReportIncidentDialog
                    defaultTeamSlug={props.defaultTeamSlug}
                    eventSlug={props.eventSlug}
                    onClose={() => setOpen(false)}
                    open={open}
                    teams={props.teams} /> }
        </>
    );
}

/**
 * Props accepted by `<DutyBookList>`.
 */
interface DutyBookListProps {
    defaultTeamSlug: string;
    eventSlug: string;
    incidents: readonly DutyBookIncident[];
    teams: readonly DutyBookTeam[];
}

/**
 * Singular day-grouped Duty Book feed with live optimistic header unread counts, optional team
 * filter chips, URL-synced expansion, and unread-until-collapsed visual state tracking.
 */
export function DutyBookList(props: DutyBookListProps) {
    const { defaultTeamSlug, eventSlug, incidents, teams } = props;

    const [ activeIncidentId ] = useQueryState('incident', parseAsString);
    const [ teamParam, setTeamParam ] = useQueryState('team', parseAsString);

    const [ sessionReadIds, setSessionReadIds ] = useState<ReadonlySet<number>>(() => new Set());
    const [ activeNewlyReadId, setActiveNewlyReadId ] = useState<number | undefined>();
    const reportedReadRef = useRef<Set<number>>(new Set());

    const expandedIncidentId = activeIncidentId ? Number(activeIncidentId) : undefined;
    if (activeNewlyReadId !== undefined && expandedIncidentId !== activeNewlyReadId)
        setActiveNewlyReadId(undefined);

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
        setActiveNewlyReadId(incidentId);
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

    const totalCount = incidents.length;
    const unreadCount = incidents.filter(
        incident => !incident.read && !incident.redacted && !sessionReadIds.has(incident.id))
        .length;

    let description: string;
    if (showTeams) {
        if (!totalCount) {
            description = 'All quiet so far';
        } else {
            description = unreadCount > 0
                ? `${unreadCount} unread · ${pluralize(totalCount, 'entry', 'entries')}`
                : pluralize(totalCount, 'entry', 'entries');
        }
    } else {
        description = unreadCount > 0 ? `${teams[0].name} · ${unreadCount} unread` : teams[0].name;
    }

    const filteredIncidents = activeTeamSlug
        ? incidents.filter(incident => incident.teamSlug === activeTeamSlug)
        : incidents;

    const days = groupScheduleEntries(
        filteredIncidents,
        incident => ({ key: incident.dateKey, label: incident.dayLabel }));

    return (
        <Page
            header={
                <Header
                    actions={
                        <ReportIncidentButton
                            defaultTeamSlug={defaultTeamSlug}
                            eventSlug={eventSlug}
                            teams={teams} />
                    }
                    description={description}
                    icon={ <BookOutlinedIcon /> }
                    title="Duty book" />
            }>
            <Stack spacing={1.5} useFlexGap>
                { showTeams &&
                    <Stack direction="row" spacing={0.75} sx={{
                        alignItems: 'center',
                        overflowX: 'auto',
                    }}>
                        <FilterChip active={activeTeamSlug === null} label="All teams"
                            onClick={() => void setTeamParam(null)} />
                        { teams.map(team => {
                            const active = activeTeamSlug === team.slug;
                            return (
                                <FilterChip key={team.slug} active={active} colour={team.colour}
                                    colourDark={team.colourDark} label={team.name}
                                    onClick={() => void setTeamParam(active ? null : team.slug)} />
                            );
                        }) }
                    </Stack> }

                <GroupedExpandableFeed
                    emptyDescription="Perhaps everything is going to plan this year?"
                    emptyIcon={ <BookOutlinedIcon fontSize="large" /> }
                    emptyTitle="No incidents reported yet"
                    groups={days}
                    queryParam="incident"
                    renderItem={incident => (
                        <DutyBookIncidentRow
                            key={incident.id}
                            eventSlug={eventSlug}
                            incident={incident}
                            showTeam={showTeams}
                            visuallyUnread={
                                (!incident.read && !sessionReadIds.has(incident.id)) ||
                                activeNewlyReadId === incident.id
                            } />
                    )} />
            </Stack>
        </Page>
    );
}
