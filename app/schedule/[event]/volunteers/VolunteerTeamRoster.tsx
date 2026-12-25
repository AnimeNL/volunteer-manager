// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import HourglassBottomOutlinedIcon from '@mui/icons-material/HourglassBottomOutlined';
import Stack from '@mui/material/Stack';

import type { VolunteerSummary } from './VolunteerDirectory';
import { Avatar } from '@components/Avatar';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ScheduleListRow } from '../components/ScheduleList';
import { ScheduleSection } from '../components/ScheduleSection';
import { TeamDot } from '../components/TeamDot';
import { getSchedulePath } from '../lib/navigationTypes';

/**
 * Props accepted by the `<VolunteerTeamRoster>` component.
 */
interface VolunteerTeamRosterProps {
    eventSlug: string;
    swapAssignmentId?: number;
    teamName: string;
    volunteers: VolunteerSummary[];
}

/**
 * Builds the primary title node for a volunteer row, appending a subtle role label for leaders.
 */
function renderVolunteerTitle(volunteer: VolunteerSummary): React.ReactNode {
    if (!volunteer.roleLeader)
        return volunteer.name;

    return (
        <>
            {volunteer.name}
            <Box
                component="span"
                sx={{ color: 'text.secondary', fontWeight: 400, ml: 0.75 }}>
                · {volunteer.role}
            </Box>
        </>
    );
}

/**
 * Renders an inline-flex subtitle line with a leading icon and single-line truncated text.
 */
function renderIconSubtitle(icon: React.ReactNode, text?: string, color?: string): React.ReactNode {
    return (
        <Stack
            component="span"
            direction="row"
            spacing={0.75}
            sx={{ alignItems: 'center', color, display: 'inline-flex', maxWidth: '100%' }}>
            {icon}
            <Box
                component="span"
                sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {text}
            </Box>
        </Stack>
    );
}

/**
 * Builds the concise supporting line for a volunteer row based on their current availability.
 */
function renderVolunteerSubtitle(
    volunteer: VolunteerSummary,
    section: 'backup' | 'offShift' | 'onShift' | 'unavailable'): React.ReactNode
{
    if (section === 'backup') {
        const label = volunteer.roleLeader
            ? 'Available to help'
            : `${volunteer.role} · Available to help`;

        return renderIconSubtitle(
            <HourglassBottomOutlinedIcon fontSize="inherit" />, label, 'info.main');
    }

    if (section === 'onShift')
        return renderIconSubtitle(<TeamDot size={6} />, volunteer.activeShift);

    if (section === 'unavailable') {
        const availability = volunteer.unavailableUntil === 'indefinite'
            ? 'Unavailable'
            : `Back at ${volunteer.unavailableUntil}`;

        return volunteer.roleLeader ? availability : `${volunteer.role} · ${availability}`;
    }

    return volunteer.roleLeader ? 'Off shift' : volunteer.role;
}

/**
 * Renders a single neutral-surface section of volunteers.
 */
function renderRosterSection(
    title: string,
    volunteers: VolunteerSummary[],
    section: 'backup' | 'offShift' | 'onShift' | 'unavailable',
    eventSlug: string,
    swapAssignmentId?: number): React.ReactNode
{
    if (!volunteers.length)
        return null;

    const isUnavailable = section === 'unavailable';
    const swapQuery = swapAssignmentId !== undefined ? `?swap=${swapAssignmentId}` : '';

    return (
        <ScheduleSection
            key={section}
            muted={isUnavailable}
            title={`${title} · ${volunteers.length}`}>
            { volunteers.map(volunteer => {
                const avatar = <Avatar src={volunteer.avatar}>{volunteer.name}</Avatar>;
                return (
                    <ScheduleListRow
                        key={volunteer.id}
                        chevron
                        href={`${getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}${swapQuery}`}
                        leading={
                            isUnavailable ? <Box sx={{ opacity: 0.55 }}>{avatar}</Box> : avatar
                        }
                        subtitle={renderVolunteerSubtitle(volunteer, section)}
                        title={renderVolunteerTitle(volunteer)}
                        virtualizeHeight={60} />
                );
            }) }
        </ScheduleSection>
    );
}

/**
 * Renders a team's volunteer roster in the Backup-First Minimal layout: Backup volunteers first,
 * followed by On shift, Off shift, and recessed Unavailable volunteers on neutral surfaces.
 */
export function VolunteerTeamRoster(props: VolunteerTeamRosterProps) {
    const { eventSlug, swapAssignmentId, teamName, volunteers } = props;

    if (!volunteers.length) {
        return (
            <EmptyStateCard
                description={`No volunteers have been assigned to ${teamName} yet.`}
                icon={ <GroupOutlinedIcon fontSize="large" /> }
                title="No volunteers assigned" />
        );
    }

    const backup: VolunteerSummary[] = [];
    const onShift: VolunteerSummary[] = [];
    const offShift: VolunteerSummary[] = [];
    const unavailable: VolunteerSummary[] = [];

    for (const volunteer of volunteers) {
        if (volunteer.activeShift && volunteer.isBackup)
            backup.push(volunteer);
        else if (volunteer.activeShift)
            onShift.push(volunteer);
        else if (volunteer.unavailableUntil)
            unavailable.push(volunteer);
        else
            offShift.push(volunteer);
    }

    return (
        <Stack spacing={2} useFlexGap>
            {renderRosterSection('Backup', backup, 'backup', eventSlug, swapAssignmentId)}
            {renderRosterSection('On shift', onShift, 'onShift', eventSlug, swapAssignmentId)}
            {renderRosterSection('Off shift', offShift, 'offShift', eventSlug, swapAssignmentId)}
            {renderRosterSection(
                'Unavailable', unavailable, 'unavailable', eventSlug, swapAssignmentId)}
        </Stack>
    );
}
