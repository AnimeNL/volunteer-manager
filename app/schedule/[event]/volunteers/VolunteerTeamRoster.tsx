// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import Stack from '@mui/material/Stack';

import type { VolunteerSummary } from './VolunteerDirectory';
import { Avatar } from '@components/Avatar';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ScheduleListRow } from '../components/ScheduleList';
import { ScheduleSection } from '../components/ScheduleSection';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

/**
 * Props accepted by the `<VolunteerTeamRoster>` component.
 */
interface VolunteerTeamRosterProps {
    eventSlug: string;
    teamName: string;
    volunteers: VolunteerSummary[];
}

/**
 * Renders a quiet neutral role pill next to a team lead’s name, adapting contrast on active rows.
 */
function renderLeaderBadge(role: string, options: { active: boolean }): React.ReactNode {
    const { active } = options;
    const tone = active
        ? 'var(--mui-palette-secondary-contrastText)'
        : 'var(--mui-palette-text-primary)';

    return (
        <Chip
            label={role}
            size="small"
            sx={{
                bgcolor: mixColor(tone, active ? 12 : 8),
                boxShadow: `inset 0 0 0 1px ${mixColor(tone, active ? 22 : 14)}`,
                color: active ? 'secondary.contrastText' : 'text.secondary',
                flexShrink: 0,
                fontWeight: 500,
            }} />
    );
}

/**
 * Builds the concise supporting line for a volunteer row based on their current availability.
 */
function renderVolunteerSubtitle(
    volunteer: VolunteerSummary,
    section: 'backup' | 'offShift' | 'onShift' | 'unavailable'): string | undefined
{
    if (section === 'backup')
        return volunteer.backupUntil ? `Available until ${volunteer.backupUntil}` : 'Available to help';

    if (section === 'onShift')
        return volunteer.activeShift;

    if (section === 'unavailable') {
        return volunteer.unavailableUntil === 'indefinite'
            ? 'Unavailable'
            : `Back ${volunteer.unavailableUntil}`;
    }

    return volunteer.nextShiftAt ? `Off shift until ${volunteer.nextShiftAt}` : 'Off shift';
}

/**
 * Renders a single section of volunteers, highlighting active on-shift rows.
 */
function renderRosterSection(
    title: string,
    volunteers: VolunteerSummary[],
    section: 'backup' | 'offShift' | 'onShift' | 'unavailable',
    eventSlug: string): React.ReactNode
{
    if (!volunteers.length)
        return null;

    const isActive = section === 'onShift';
    const isUnavailable = section === 'unavailable';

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
                        badge={volunteer.leaderRole
                            ? renderLeaderBadge(volunteer.leaderRole, { active: isActive })
                            : undefined}
                        chevron
                        href={getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}
                        leading={
                            isUnavailable ? <Box sx={{ opacity: 0.55 }}>{avatar}</Box> : avatar
                        }
                        state={isActive ? 'active' : undefined}
                        subtitle={renderVolunteerSubtitle(volunteer, section)}
                        title={volunteer.name}
                        virtualizeHeight={60} />
                );
            }) }
        </ScheduleSection>
    );
}

/**
 * Renders a team’s volunteer roster with Backup volunteers first, followed by active On shift,
 * Off shift, and recessed Unavailable volunteers.
 */
export function VolunteerTeamRoster(props: VolunteerTeamRosterProps) {
    const { eventSlug, teamName, volunteers } = props;

    if (!volunteers.length) {
        return (
            <EmptyStateCard
                description={`No volunteers have been assigned to ${teamName} yet.`}
                icon={ <GroupOutlinedIcon fontSize="large" /> }
                title="No volunteers assigned" />
        );
    }

    const sections: Record<'backup' | 'offShift' | 'onShift' | 'unavailable', VolunteerSummary[]> = {
        backup: [],
        onShift: [],
        offShift: [],
        unavailable: [],
    };
    for (const volunteer of volunteers) {
        const key = volunteer.activeShift
            ? (volunteer.isBackup ? 'backup' : 'onShift')
            : (volunteer.unavailableUntil ? 'unavailable' : 'offShift');
        sections[key].push(volunteer);
    }

    return (
        <Stack spacing={2} useFlexGap>
            {renderRosterSection('Backup', sections.backup, 'backup', eventSlug)}
            {renderRosterSection('On shift', sections.onShift, 'onShift', eventSlug)}
            {renderRosterSection('Off shift', sections.offShift, 'offShift', eventSlug)}
            {renderRosterSection('Unavailable', sections.unavailable, 'unavailable', eventSlug)}
        </Stack>
    );
}
