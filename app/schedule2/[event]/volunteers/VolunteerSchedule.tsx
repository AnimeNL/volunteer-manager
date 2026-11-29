// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Fragment } from 'react';

import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import Stack from '@mui/material/Stack';
import StarIcon from '@mui/icons-material/Star';

import type { VolunteerScheduleData, VolunteerScheduleEntry } from '../lib/data/volunteerData';
import { Alert } from '../components/Alert';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandableScheduleRow } from '../components/ExpandableScheduleRow';
import { ScheduleListRow } from '../components/ScheduleList';
import { ScheduleListSkeleton } from '../components/ScheduleListSkeleton';
import { ScheduleSection } from '../components/ScheduleSection';
import { VolunteerNotesCard } from './VolunteerNotesCard';
import { VolunteerNotesEditor } from './VolunteerNotesEditor';
import { VolunteerShiftDetails } from './VolunteerShiftDetails';
import { getSchedulePath } from '../lib/navigationTypes';

/**
 * Props accepted by the `<VolunteerSchedule>` component.
 */
interface VolunteerScheduleProps {
    eventSlug: string;
    schedule: VolunteerScheduleData;
}

/**
 * Builds the leading icon for a schedule row (star for favourited events, calendar note for shifts
 * when shifts and favourited events appear together).
 */
function renderEntryIcon(entry: VolunteerScheduleEntry): React.ReactNode {
    if (entry.type === 'favourite') {
        return (
            <StarIcon
                fontSize="small"
                sx={{ color: entry.isPast ? 'text.disabled' : 'text.secondary' }} />
        );
    }

    return (
        <EventNoteOutlinedIcon
            fontSize="small"
            sx={{ color: entry.isPast ? 'text.disabled' : 'primary.main' }} />
    );
}

/**
 * Builds the title node for a schedule row, styling favourited events in muted italics so they
 * remain visually distinct from assigned volunteer shifts.
 */
function renderEntryTitle(entry: VolunteerScheduleEntry): React.ReactNode {
    if (entry.type !== 'favourite')
        return entry.title;

    return (
        <Box
            component="span"
            sx={{
                color: entry.isPast ? 'text.disabled' : 'text.secondary',
                fontStyle: 'italic',
                pr: 0.25,
            }}>
            {entry.title}
        </Box>
    );
}

/**
 * Shared day-grouped volunteer schedule view displaying assigned shifts and (when viewing oneself)
 * interleaved favourited program events.
 */
export function VolunteerSchedule(props: VolunteerScheduleProps) {
    const { eventSlug, schedule } = props;
    const { accessLevel, days, hasFavourites, hasShifts, id, isSelf, name, notes } = schedule;

    const editableNotes = notes.filter(entry => entry.canEdit);
    const hasExistingNotes = notes.some(entry => !!entry.notes);
    const hasMixedEntries = hasShifts && hasFavourites;

    const notesAction = editableNotes.length > 0 && id !== undefined
        ? (
            <VolunteerNotesEditor
                editableNotes={editableNotes}
                eventSlug={eventSlug}
                hasExistingNotes={hasExistingNotes}
                userId={id}
                volunteerName={name} />
        )
        : undefined;

    if (!days.length) {
        return (
            <Stack spacing={2} useFlexGap>
                <VolunteerNotesCard action={notesAction} notes={notes} />
                <EmptyStateCard
                    description={
                        isSelf
                            ? 'Your shifts haven’t been scheduled yet.'
                            : `${name} hasn’t been assigned any shifts yet.`
                    } />
            </Stack>
        );
    }

    return (
        <Stack spacing={2} useFlexGap>
            <VolunteerNotesCard action={notesAction} notes={notes} />
            { accessLevel === 'shared-shift' &&
                <Alert severity="info" title="Shared shift view">
                    Only shifts you share or hand off with {name} are shown here.
                </Alert> }
            { isSelf && !hasShifts && hasFavourites &&
                <Alert severity="warning">
                    Your shifts haven’t been scheduled yet. Only your favourited events are shown
                    below.
                </Alert> }
            { hasMixedEntries &&
                <Alert severity="warning" title="Shifts & favourites mixed">
                    Your schedule contains both assigned shifts and favourited events — take care
                    not to confuse them.
                </Alert> }
            { days.map((day, index) => (
                <Fragment key={day.dateKey}>
                    { index > 0 && day.isPast && !days[index - 1].isPast && <Divider /> }
                    <ScheduleSection muted={day.isPast} title={day.label} variant="segmented">
                        { day.entries.map(entry => {
                            const leading = hasMixedEntries || entry.type === 'favourite'
                                ? renderEntryIcon(entry)
                                : undefined;
                            if (entry.type === 'shift' && entry.shiftDetails) {
                                const shiftId = entry.id.startsWith('s/')
                                    ? entry.id.slice(2)
                                    : undefined;

                                return (
                                    <ExpandableScheduleRow
                                        key={entry.id}
                                        leading={leading}
                                        progress={entry.progress}
                                        queryParam={shiftId ? 'shift' : undefined}
                                        queryValue={shiftId}
                                        state={entry.state}
                                        title={entry.title}
                                        trailing={entry.time}>
                                        <VolunteerShiftDetails
                                            activityId={entry.activityId}
                                            details={entry.shiftDetails}
                                            eventSlug={eventSlug}
                                            isSelf={isSelf} />
                                    </ExpandableScheduleRow>
                                );
                            }

                            return (
                                <ScheduleListRow
                                    key={entry.id}
                                    chevron={entry.activityId !== undefined}
                                    href={entry.activityId !== undefined
                                        ? getSchedulePath(eventSlug, `/events/${entry.activityId}`)
                                        : undefined}
                                    leading={leading}
                                    progress={entry.progress}
                                    state={entry.state}
                                    title={renderEntryTitle(entry)}
                                    trailing={entry.time} />
                            );
                        }) }
                    </ScheduleSection>
                </Fragment>
            )) }
        </Stack>
    );
}

/**
 * Shared loading skeleton matching `<VolunteerSchedule>`'s day-grouped list layout.
 */
export function VolunteerScheduleSkeleton() {
    return (
        <ScheduleListSkeleton
            groups={[
                { rows: [ 195, 165, 210 ], titleWidth: 68, trailingWidth: 72 },
                { rows: [ 180, 155 ], titleWidth: 76, trailingWidth: 72 },
            ]}
            variant="segmented" />
    );
}
