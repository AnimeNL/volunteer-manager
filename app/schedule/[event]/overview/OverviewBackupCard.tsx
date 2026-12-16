// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Divider from '@mui/material/Divider';
import HourglassBottomOutlinedIcon from '@mui/icons-material/HourglassBottomOutlined';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { OverviewBackupData, OverviewUpcomingBackupVolunteer } from './OverviewBackupSelector';
import { OverviewCardFooterContent } from './OverviewCardFooterContent';
import { OverviewExpandableCard, OverviewToggleRow, OverviewVolunteerRow,
    formatVolunteerNames } from './OverviewExpandableCard';
import { getSchedulePath } from '../lib/navigationTypes';

/**
 * Threshold (in minutes) at which a starting backup shift is highlighted as imminent.
 */
const kImminentThresholdMinutes = 15;

/**
 * Props accepted by `<OverviewBackupCard>`.
 */
interface OverviewBackupCardProps {
    data: OverviewBackupData;
    eventSlug: string;
}

function BackupUpNextFooter(props: {
    onToggle: () => void;
    upcoming: readonly OverviewUpcomingBackupVolunteer[];
}) {
    const { onToggle, upcoming } = props;
    const earliest = upcoming[0];
    const imminent = earliest.minutesUntil <= kImminentThresholdMinutes;

    return (
        <>
            <Divider />
            <FooterRow onClick={onToggle}>
                <OverviewCardFooterContent
                    imminent={imminent}
                    timing={`at ${earliest.from}`}
                    title={formatVolunteerNames(upcoming.map(volunteer => volunteer.firstName))} />
            </FooterRow>
        </>
    );
}

/**
 * Displays an expandable M3 card on the schedule overview listing volunteers currently available
 * for backup, with right-hand team count pills and a compact "Up next" footer strip when a
 * handover is approaching.
 */
export function OverviewBackupCard(props: OverviewBackupCardProps) {
    const { data, eventSlug } = props;
    const { active, teams, upcoming } = data;

    if (!active.length && !upcoming.length)
        return null;

    const isMultiTeam = teams.length > 1;
    const activeNames = active.length > 0
        ? formatVolunteerNames(active.map(volunteer => volunteer.firstName))
        : 'None right now';

    return (
        <OverviewExpandableCard
            collapsedFooter={upcoming.length > 0
                ? onToggle => <BackupUpNextFooter onToggle={onToggle} upcoming={upcoming} />
                : undefined}
            icon={ <HourglassBottomOutlinedIcon fontSize="small" /> }
            subtitle={activeNames}
            teams={teams}
            title="Available for backup">
            { active.map(volunteer => (
                <OverviewVolunteerRow
                    key={volunteer.id}
                    avatar={volunteer.avatar}
                    href={getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}
                    name={volunteer.name}
                    showTeam={isMultiTeam}
                    subtitle={isMultiTeam ? `until ${volunteer.until}` : `Until ${volunteer.until}`}
                    teamColourLight={volunteer.teamColourLight}
                    teamName={volunteer.teamName} />
            )) }

            { upcoming.length > 0 &&
                <>
                    { active.length > 0 && <Divider /> }
                    <Typography
                        color="textSecondary"
                        component="div"
                        sx={{ px: 1.5, pt: 1 }}
                        variant="overline">
                        Up next
                    </Typography>
                    { upcoming.map(volunteer => (
                        <OverviewVolunteerRow
                            key={`upcoming-${volunteer.id}`}
                            avatar={volunteer.avatar}
                            href={getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}
                            name={volunteer.name}
                            showTeam={isMultiTeam}
                            subtitle={`${volunteer.from}–${volunteer.until}`}
                            teamColourLight={volunteer.teamColourLight}
                            teamName={volunteer.teamName} />
                    )) }
                </> }
        </OverviewExpandableCard>
    );
}

const FooterRow = styled(OverviewToggleRow)(({ theme }) => ({
    padding: theme.spacing(1, 1.5),
}));
