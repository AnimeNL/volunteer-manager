// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Fragment } from 'react';

import Box from '@mui/material/Box';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { Markdown } from '@components/Markdown';
import { TeamLabel } from '../components/TeamDot';
import { mixColor } from '../lib/scheduleStyles';

/**
 * Single team-scoped announcement active for an event.
 */
export interface OverviewAnnouncement {
    message: string;
    teamColour: string;
    teamColourDark: string;
    teamId: number;
    teamName: string;
    updatedAtMs?: number;
}

/**
 * Resolved announcements payload for the signed-in volunteer on the overview page.
 */
interface OverviewAnnouncementsData {
    announcements: OverviewAnnouncement[];
    showTeamHeaders: boolean;
}

/**
 * Props accepted by `<OverviewAnnouncements>`.
 */
interface OverviewAnnouncementsProps {
    data: OverviewAnnouncementsData;
    updatedLabel?: string;
}

/**
 * High-visibility Material Design 3 announcement card displayed at the top of the schedule portal
 * overview page. Uses a solid warning header band over a soft warning-tinted body, and mirrors
 * `<VolunteerNotesCard>`'s `<TeamDot>` + overline headers when a volunteer belongs to multiple
 * teams.
 */
export function OverviewAnnouncements(props: OverviewAnnouncementsProps) {
    const { data, updatedLabel } = props;
    const { announcements, showTeamHeaders } = data;

    if (!announcements.length)
        return null;

    const title = announcements.length > 1 ? 'Announcements' : 'Announcement';

    return (
        <Box
            aria-label={title}
            component="section"
            role="region"
            sx={{
                bgcolor: mixColor(
                    'var(--mui-palette-warning-main)', 22, 'var(--mui-palette-m3-sheet)'),
                borderRadius: 1,
                overflow: 'hidden',
            }}>
            <Stack
                direction="row"
                spacing={1}
                sx={{
                    alignItems: 'center',
                    bgcolor: 'warning.main',
                    color: 'warning.contrastText',
                    justifyContent: 'space-between',
                    px: 1.5,
                    py: 1,
                }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <CampaignOutlinedIcon fontSize="small" />
                    <Typography component="div" sx={{ fontWeight: 700 }} variant="subtitle2" noWrap>
                        {title}
                    </Typography>
                </Stack>
                { !!updatedLabel &&
                    <Typography
                        component="div"
                        sx={{ flexShrink: 0, fontWeight: 500, opacity: 0.9 }}
                        variant="caption">
                        {updatedLabel}
                    </Typography> }
            </Stack>

            <Stack spacing={1.25} sx={{ p: 1.5 }}>
                { announcements.map((entry, index) => (
                    <Fragment key={entry.teamId}>
                        { index > 0 && <Divider /> }
                        <Stack spacing={0.5}>
                            { showTeamHeaders &&
                                <TeamLabel
                                    colour={entry.teamColour}
                                    colourDark={entry.teamColourDark}
                                    name={entry.teamName} /> }
                            <Markdown content={entry.message} variant="body2" />
                        </Stack>
                    </Fragment>
                )) }
            </Stack>
        </Box>
    );
}
