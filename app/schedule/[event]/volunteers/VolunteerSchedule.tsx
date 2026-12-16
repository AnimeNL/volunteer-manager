// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import AddIcon from '@mui/icons-material/Add';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import StarIcon from '@mui/icons-material/Star';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { ShiftOfferStatus, VolunteerScheduleData, VolunteerScheduleEntry }
    from './volunteerScheduleData';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandableScheduleGroup, ExpandableScheduleRow } from '../components/ExpandableScheduleRow';
import { ScheduleListRow } from '../components/ScheduleList';
import { ScheduleSection } from '../components/ScheduleSection';
import { StatusIcon } from '../components/ScheduleRowPrimitives';
import { VolunteerNotesCard } from './VolunteerNotesCard';
import { VolunteerNotesEditor } from './VolunteerNotesEditor';
import { VolunteerShiftDetails } from './VolunteerShiftDetails';
import { getSchedulePath } from '../lib/navigationTypes';

import { kCardBorderRadiusPx, kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the `<VolunteerSchedule>` component.
 */
interface VolunteerScheduleProps {
    backupOffersEnabled?: boolean;
    eventSlug: string;
    openShiftCount?: number;
    schedule: VolunteerScheduleData;
}

/**
 * Renders the M3 tonal button linking to `/schedule/[event]/schedule/open` when open shifts
 * are available or backup offers are enabled for the signed-in volunteer.
 */
function renderOpenShiftsButton(eventSlug: string, count: number): React.ReactNode {
    const badgeLabel = count > 0 ? `${count} open` : 'Offer backup';

    return (
        <Button
            component={Link}
            fullWidth
            href={getSchedulePath(eventSlug, '/schedule/open')}
            sx={{
                bgcolor: 'm3.tileAccentC.background',
                borderRadius: `${kCardBorderRadiusPx}px`,
                color: 'm3.tileAccentC.text',
                fontWeight: 600,
                justifyContent: 'space-between',
                px: 2,
                py: 1.125,
                textTransform: 'none',
                '&:hover': {
                    bgcolor: 'm3.tileAccentC.background',
                    opacity: 0.92,
                },
            }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                <AddIcon fontSize="small" />
                <span>Up for another shift?</span>
            </Stack>
            <Typography
                component="span"
                variant="caption"
                sx={{
                    bgcolor: 'm3.tileAccentC.iconBackground',
                    borderRadius: `${kPillBorderRadius}px`,
                    color: 'm3.tileAccentC.icon',
                    flexShrink: 0,
                    fontWeight: 600,
                    px: 1.25,
                    py: 0.25,
                }}>
                {badgeLabel}
            </Typography>
        </Button>
    );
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
 * Builds the compact 16px amber summary icon rendered on shifts with an active offer request.
 */
function renderOfferStatusAdornment(status?: ShiftOfferStatus): React.ReactNode {
    if (!status)
        return undefined;

    if (status === 'pending') {
        return (
            <StatusIcon
                icon={ <ScheduleOutlinedIcon sx={{ fontSize: 16 }} /> }
                title="Waiting for lead approval"
                tone="warning" />
        );
    }

    return (
        <StatusIcon
            icon={ <SwapHorizIcon sx={{ fontSize: 16 }} /> }
            title="Approved, awaiting reassignment"
            tone="warning" />
    );
}

/**
 * Shared day-grouped volunteer schedule view displaying assigned shifts and (when viewing oneself)
 * interleaved favourited program events.
 */
export function VolunteerSchedule(props: VolunteerScheduleProps) {
    const { backupOffersEnabled = false, eventSlug, openShiftCount = 0, schedule } = props;
    const { accessLevel, days, hasFavourites, hasShifts, id, isSelf, name, notes } = schedule;
    const showOpenShiftsButton = isSelf && (openShiftCount > 0 || backupOffersEnabled);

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
                { showOpenShiftsButton && renderOpenShiftsButton(eventSlug, openShiftCount) }
            </Stack>
        );
    }

    const firstPastIndex = days.findIndex(day => day.isPast);
    const openShiftsInsertIndex = firstPastIndex === -1 ? days.length : firstPastIndex;

    const renderDaySection = (day: VolunteerScheduleData['days'][number]) => (
        <ScheduleSection
            key={day.dateKey}
            muted={day.isPast}
            showPastDivider={day.showPastDivider}
            title={day.label}
            variant="segmented">
            { day.entries.map(entry => {
                const leading = hasMixedEntries || entry.type === 'favourite'
                    ? renderEntryIcon(entry)
                    : undefined;
                if (entry.type === 'shift') {
                    return (
                        <ExpandableScheduleRow
                            key={`s/${entry.assignmentId}`}
                            leading={leading}
                            progress={entry.progress}
                            queryValue={String(entry.assignmentId)}
                            state={entry.state}
                            title={entry.title}
                            trailing={entry.time}
                            trailingAdornment={renderOfferStatusAdornment(entry.offerStatus)}>
                            <VolunteerShiftDetails
                                activityId={entry.activityId}
                                assignmentId={entry.assignmentId}
                                canOffer={entry.canOffer}
                                details={entry.shiftDetails}
                                eventSlug={eventSlug}
                                fullTime={entry.fullTime}
                                isSelf={isSelf}
                                offerStatus={entry.offerStatus}
                                requiresOfferApproval={entry.requiresOfferApproval}
                                title={entry.title} />
                        </ExpandableScheduleRow>
                    );
                }

                return (
                    <ScheduleListRow
                        key={`f/${entry.timeslotId}`}
                        chevron
                        href={getSchedulePath(eventSlug, `/events/${entry.activityId}`)}
                        leading={leading}
                        progress={entry.progress}
                        state={entry.state}
                        title={renderEntryTitle(entry)}
                        trailing={entry.time} />
                );
            }) }
        </ScheduleSection>
    );

    return (
        <Stack spacing={2} useFlexGap>
            <VolunteerNotesCard action={notesAction} notes={notes} />
            { accessLevel === 'shared-shift' &&
                <Alert severity="info">
                    <AlertTitle>Shared shift view</AlertTitle>
                    Only shifts you share or hand off with {name} are shown here.
                </Alert> }
            { isSelf && !hasShifts && hasFavourites &&
                <Alert severity="warning">
                    <AlertTitle>No shifts scheduled yet</AlertTitle>
                    Only your favourited events are shown below.
                </Alert> }
            { hasMixedEntries &&
                <Alert severity="warning">
                    <AlertTitle>Shifts &amp; favourites mixed</AlertTitle>
                    Your schedule contains both assigned shifts and favourited events, so take care
                    not to confuse them.
                </Alert> }
            <ExpandableScheduleGroup queryParam="shift">
                { days.slice(0, openShiftsInsertIndex).map(renderDaySection) }
                { showOpenShiftsButton && renderOpenShiftsButton(eventSlug, openShiftCount) }
                { days.slice(openShiftsInsertIndex).map(renderDaySection) }
            </ExpandableScheduleGroup>
        </Stack>
    );
}
