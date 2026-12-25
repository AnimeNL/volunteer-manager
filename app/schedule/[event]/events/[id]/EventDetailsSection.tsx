// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import EighteenUpRatingOutlinedIcon from '@mui/icons-material/EighteenUpRatingOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';

import { EventDescriptionRow } from './EventDescriptionRow';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { pluralize } from '../../lib/format';

/**
 * Props accepted by the `<EventDetailsSection>` component.
 */
interface EventDetailsSectionProps {
    adultsOnly?: boolean;
    description?: string;
    maxVisitors?: number;
    url?: string;
    /**
     * When set, renders a warning row at the top of the Details section for internal or hidden
     * events.
     */
    visibility?: 'hidden' | 'internal';
}

/**
 * Displays inline event details (visibility warning, description, capacity, age restriction, and
 * website link) in a native Material Design 3 conjoined list.
 */
export function EventDetailsSection(props: EventDetailsSectionProps) {
    const { adultsOnly, description, maxVisitors, url, visibility } = props;

    if (!visibility && !description && !maxVisitors && !adultsOnly && !url)
        return null;

    const visibilityLabel = visibility === 'internal'
        ? 'Not listed on the public programme'
        : 'Don’t share with visitors';
    const visibilityChip = visibility === 'internal' ? 'Internal' : 'Hidden';

    return (
        <ScheduleSection title="Details">
            { !!visibility &&
                <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        px: 1.5,
                        py: 1.125,
                    }}>
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                        <VisibilityOffOutlinedIcon
                            color="warning"
                            fontSize="small"
                            sx={{ flexShrink: 0 }} />
                        <Typography sx={{ color: 'warning.main', fontWeight: 500 }} variant="body2">
                            {visibilityLabel}
                        </Typography>
                    </Stack>
                    <Chip color="warning" label={visibilityChip} size="small" variant="tonal" />
                </Stack> }
            { !!description && <EventDescriptionRow description={description} /> }
            { !!maxVisitors &&
                <ScheduleListRow
                    leading={<GroupsOutlinedIcon fontSize="small" sx={{ color: 'text.secondary' }} />}
                    title="Capacity"
                    trailing={pluralize(maxVisitors, 'visitor')} /> }
            { !!adultsOnly &&
                <ScheduleListRow
                    leading={<EighteenUpRatingOutlinedIcon fontSize="small" color="error" />}
                    title="Age restriction"
                    trailing={
                        <Box component="span" sx={{ color: 'error.main', fontWeight: 500 }}>
                            Adults only
                        </Box>
                    } /> }
            { !!url &&
                <ButtonBase
                    component="a"
                    href={url}
                    rel="noopener noreferrer"
                    sx={{
                        alignItems: 'center',
                        color: 'primary.main',
                        display: 'flex',
                        gap: 1.5,
                        justifyContent: 'space-between',
                        px: 1.5,
                        py: 1.125,
                        textDecoration: 'none',
                        transition: 'background-color 200ms cubic-bezier(0.4, 0, 0.2, 1)',
                        width: '100%',
                        '&:hover': { bgcolor: 'action.hover' },
                    }}
                    target="_blank">
                    <Stack
                        direction="row"
                        spacing={1.5}
                        sx={{ alignItems: 'center', minWidth: 0 }}>
                        <LanguageOutlinedIcon fontSize="small" />
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            AnimeCon website
                        </Typography>
                    </Stack>
                    <OpenInNewIcon fontSize="small" />
                </ButtonBase> }
        </ScheduleSection>
    );
}
