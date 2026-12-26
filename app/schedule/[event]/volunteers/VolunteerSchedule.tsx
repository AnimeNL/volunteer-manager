// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import AddIcon from '@mui/icons-material/Add';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Diversity3OutlinedIcon from '@mui/icons-material/Diversity3Outlined';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import LabelImportantOutlinedIcon from '@mui/icons-material/LabelImportantOutlined';
import RestaurantOutlinedIcon from '@mui/icons-material/RestaurantOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined';
import StarIcon from '@mui/icons-material/Star';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { ShiftCategoryTone } from '@lib/database';
import type { ShiftOfferStatus, VolunteerScheduleData, VolunteerScheduleEntry }
    from './VolunteerDirectory';
import type { VolunteerScheduleChanges } from '../schedule/ScheduleChangeTracker';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandableScheduleGroup, ExpandableScheduleRow } from '../components/ExpandableScheduleRow';
import { ScheduleChangesBanner } from '../schedule/ScheduleChangesBanner';
import { ScheduleListRow } from '../components/ScheduleList';
import { ScheduleFilterList } from './ScheduleFilterList';
import { ScheduleSection } from '../components/ScheduleSection';
import { type ScheduleRowAccent, StatusIcon } from '../components/ScheduleRowPrimitives';
import { VolunteerNotesCard } from './VolunteerNotesCard';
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
    openShiftsEnabled?: boolean;
    schedule: VolunteerScheduleData;
    scheduleChanges?: VolunteerScheduleChanges;
}

/**
 * Renders the M3 tonal button linking to `/schedule/[event]/schedule/open` when open shifts
 * are available or backup offers are enabled for the signed-in volunteer.
 */
function renderOpenShiftsButton(options: {
    count: number;
    eventSlug: string;
    isBackupOnly: boolean;
}): React.ReactNode {
    const { count, eventSlug, isBackupOnly } = options;
    return (
        <Button
            component={Link}
            fullWidth
            href={getSchedulePath(eventSlug, '/schedule/open')}
            sx={{
                bgcolor: 'm3.tileAccentC.background',
                borderRadius: `${kCardBorderRadiusPx}px`,
                color: 'm3.tileAccentC.text',
                justifyContent: 'space-between',
                px: 2,
                py: 1.125,
                '&:hover': {
                    bgcolor: 'm3.tileAccentC.background',
                    opacity: 0.92,
                },
            }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                <AddIcon fontSize="small" />
                <span>{isBackupOnly ? 'Offer backup cover?' : 'Up for another shift?'}</span>
            </Stack>
            { !isBackupOnly && count > 0 &&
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
                    {count} open
                </Typography> }
        </Button>
    );
}

/**
 * M3 tonal accent and semantic icon mapping for each configured shift category tone.
 */
const kShiftTonePresentation: Record<ShiftCategoryTone, {
    accent: ScheduleRowAccent;
    icon: typeof GroupsOutlinedIcon;
}> = {
    Highlight: { accent: 'tileAccentC', icon: LabelImportantOutlinedIcon },
    Meal: { accent: 'tileAccentF', icon: RestaurantOutlinedIcon },
    Organisation: { accent: 'tileAccentD', icon: GroupsOutlinedIcon },
    Social: { accent: 'tileAccentE', icon: Diversity3OutlinedIcon },
};

/**
 * Builds the leading icon for a schedule row (star for favourited events, semantic tone icon for
 * accented shifts, or calendar note for shifts when shifts and favourited events appear together).
 */
function renderEntryIcon(entry: VolunteerScheduleEntry): React.ReactNode {
    if (entry.type === 'shift' && entry.categoryTone) {
        const { accent, icon: Icon } = kShiftTonePresentation[entry.categoryTone];
        return (
            <Icon
                fontSize="small"
                sx={{ color: entry.isPast ? 'text.disabled' : `m3.${accent}.icon` }} />
        );
    }

    const isFavourite = entry.type === 'favourite';
    const isDimmed = entry.isPast || (isFavourite && !!entry.clash);
    const Icon = isFavourite ? StarIcon : EventNoteOutlinedIcon;
    const color = isDimmed ? 'text.disabled' : (isFavourite ? 'text.secondary' : 'primary.main');
    return <Icon fontSize="small" sx={{ color }} />;
}

/**
 * Builds the title node for a schedule row, styling favourited events in muted italics so they
 * remain visually distinct from assigned volunteer shifts.
 */
function renderEntryTitle(entry: VolunteerScheduleEntry): React.ReactNode {
    if (entry.type !== 'favourite')
        return entry.title;

    const isDimmed = entry.isPast || !!entry.clash;
    return (
        <Box
            component="span"
            sx={{
                color: isDimmed ? 'text.disabled' : 'text.secondary',
                fontStyle: 'italic',
                pr: 0.25,
            }}>
            {entry.title}
        </Box>
    );
}

/**
 * Builds the subtitle string for a favourited event, surfacing any shift clash ahead of the room.
 */
function formatFavouriteSubtitle(
    entry: Extract<VolunteerScheduleEntry, { type: 'favourite' }>): string | undefined
{
    if (entry.clash) {
        const clashLabel = `Clashes with ${entry.clash.title}`;
        return entry.location ? `${clashLabel} · ${entry.location}` : clashLabel;
    }

    return entry.location;
}

/**
 * Builds the compact 16px amber summary icon rendered on shifts with an active offer request or
 * pending outgoing swap invite.
 */
function renderOfferStatusAdornment(
    status?: ShiftOfferStatus, hasPendingSwap?: boolean): React.ReactNode
{
    if (status) {
        const isPending = status === 'pending';
        const Icon = isPending ? ScheduleOutlinedIcon : SwapHorizIcon;
        const title = isPending ? 'Waiting for lead approval' : 'Approved, awaiting reassignment';
        return <StatusIcon icon={ <Icon sx={{ fontSize: 16 }} /> } title={title} tone="warning" />;
    }

    if (hasPendingSwap) {
        return (
            <StatusIcon
                icon={ <SwapHorizIcon sx={{ fontSize: 16 }} /> }
                title="Swap invite pending"
                tone="warning" />
        );
    }

    return undefined;
}

/**
 * Shared day-grouped volunteer schedule view displaying assigned shifts and (when viewing oneself)
 * interleaved favourited programme events.
 */
export function VolunteerSchedule(props: VolunteerScheduleProps) {
    const {
        backupOffersEnabled = false, eventSlug, openShiftCount = 0, openShiftsEnabled = false,
        schedule, scheduleChanges,
    } = props;
    const {
        accessLevel, days, hasFavourites, hasScheduledTeam, hasShifts, id, isSelf, name, notes,
    } = schedule;
    const isBackupOnly = !openShiftsEnabled && backupOffersEnabled;
    const showOpenShiftsButton = isSelf && (openShiftCount > 0 || backupOffersEnabled);

    const hasMixedEntries = hasShifts && hasFavourites;

    if (!days.length) {
        let emptyTitle: string;
        let emptyDescription: string;

        if (isSelf && !hasScheduledTeam) {
            emptyTitle = 'Nothing planned yet';
            emptyDescription =
                'Star events in the programme to build your personal festival schedule.';
        } else if (isSelf) {
            emptyTitle = 'Nothing on your schedule yet';
            emptyDescription =
                'Your shifts haven’t been scheduled yet. Star events in the programme to plan ' +
                'your weekend in the meantime.';
        } else {
            emptyTitle = 'No shifts scheduled';
            emptyDescription = `${name} doesn’t have any shifts scheduled.`;
        }

        const emptyAction = isSelf ? (
            <Button
                component={Link}
                endIcon={ <ChevronRightIcon fontSize="small" /> }
                href={getSchedulePath(eventSlug, '/areas')}
                size="small"
                variant="contained">
                { !hasScheduledTeam ? 'Browse programme' : 'Browse events' }
            </Button>
        ) : undefined;
        const emptyIcon = isSelf && !hasScheduledTeam
            ? <StarBorderOutlinedIcon fontSize="large" />
            : <EventNoteOutlinedIcon fontSize="large" />;

        return (
            <Stack spacing={2} useFlexGap>
                <VolunteerNotesCard
                    eventSlug={eventSlug}
                    notes={notes}
                    userId={id}
                    volunteerName={name} />
                { !!scheduleChanges &&
                    <ScheduleChangesBanner
                        changes={scheduleChanges.changes}
                        eventSlug={eventSlug}
                        sinceLabel={scheduleChanges.sinceLabel} /> }
                <EmptyStateCard
                    action={emptyAction}
                    description={emptyDescription}
                    icon={emptyIcon}
                    title={emptyTitle} />
                { showOpenShiftsButton &&
                    renderOpenShiftsButton({ count: openShiftCount, eventSlug, isBackupOnly }) }
            </Stack>
        );
    }

    const openShiftsButton = showOpenShiftsButton
        ? renderOpenShiftsButton({ count: openShiftCount, eventSlug, isBackupOnly })
        : undefined;

    const renderEntryNode = (entry: VolunteerScheduleEntry) => {
        const tone = entry.type === 'shift' && entry.categoryTone
            ? kShiftTonePresentation[entry.categoryTone]
            : undefined;
        const leading = hasMixedEntries || entry.type === 'favourite' || !!tone
            ? renderEntryIcon(entry)
            : undefined;

        if (entry.type === 'shift') {
            return (
                <ExpandableScheduleRow
                    key={`s/${entry.assignmentId}`}
                    accent={tone?.accent}
                    leading={leading}
                    progress={entry.progress}
                    queryValue={String(entry.assignmentId)}
                    state={entry.state}
                    title={entry.title}
                    trailing={entry.time}
                    trailingAdornment={
                        renderOfferStatusAdornment(entry.offerStatus, !!entry.pendingSwap)
                    }>
                    <VolunteerShiftDetails
                        activityId={entry.activityId}
                        assignmentId={entry.assignmentId}
                        backupCancelState={entry.backupCancelState}
                        details={entry.shiftDetails}
                        eventSlug={eventSlug}
                        fullTime={entry.fullTime}
                        isSelf={isSelf}
                        isSoleBackupCover={entry.isSoleBackupCover}
                        offerAction={entry.offerAction}
                        offerStatus={entry.offerStatus}
                        pendingSwap={entry.pendingSwap}
                        requiresOfferApproval={entry.requiresOfferApproval}
                        teamName={entry.teamName}
                        title={entry.title} />
                </ExpandableScheduleRow>
            );
        }

        const hasClash = !!entry.clash;
        const clashAdornment = hasClash ? (
            <StatusIcon
                icon={ <EventBusyOutlinedIcon sx={{ fontSize: 16 }} /> }
                title={`Clashes with ${entry.clash!.title} (${entry.clash!.time})`}
                tone="warning" />
        ) : undefined;

        return (
            <ScheduleListRow
                key={`f/${entry.timeslotId}`}
                chevron
                href={getSchedulePath(eventSlug, `/events/${entry.activityId}`)}
                leading={leading}
                progress={entry.progress}
                state={hasClash && !entry.isPast ? 'muted' : entry.state}
                subtitle={formatFavouriteSubtitle(entry)}
                title={renderEntryTitle(entry)}
                trailing={entry.time}
                trailingAdornment={clashAdornment} />
        );
    };

    const showFilterChips = isSelf && hasMixedEntries;
    const firstPastIndex = days.findIndex(day => day.isPast);
    const openShiftsInsertIndex = firstPastIndex === -1 ? days.length : firstPastIndex;

    const renderDaySection = (day: VolunteerScheduleData['days'][number]) => (
        <ScheduleSection
            key={day.dateKey}
            muted={day.isPast}
            showPastDivider={day.showPastDivider}
            title={day.label}
            variant="segmented">
            { day.entries.map(renderEntryNode) }
        </ScheduleSection>
    );

    return (
        <Stack spacing={2} useFlexGap>
            <VolunteerNotesCard
                eventSlug={eventSlug}
                notes={notes}
                userId={id}
                volunteerName={name} />
            { accessLevel === 'shared-shift' &&
                <Alert severity="info">
                    <AlertTitle>Shared shift view</AlertTitle>
                    Only shifts you share or hand off with {name} are shown here.
                </Alert> }
            { !!scheduleChanges &&
                <ScheduleChangesBanner
                    changes={scheduleChanges.changes}
                    eventSlug={eventSlug}
                    sinceLabel={scheduleChanges.sinceLabel} /> }
            { showFilterChips &&
                <ScheduleFilterList
                    days={days.map(day => ({
                        dateKey: day.dateKey,
                        isPast: day.isPast,
                        label: day.label,
                        rows: day.entries.map(entry => ({
                            key: entry.type === 'shift'
                                ? `s/${entry.assignmentId}`
                                : `f/${entry.timeslotId}`,
                            node: renderEntryNode(entry),
                            type: entry.type,
                        })),
                    }))}
                    openShiftsButton={openShiftsButton} /> }
            { !showFilterChips &&
                <ExpandableScheduleGroup queryParam="shift">
                    { days.slice(0, openShiftsInsertIndex).map(renderDaySection) }
                    { openShiftsButton }
                    { days.slice(openShiftsInsertIndex).map(renderDaySection) }
                </ExpandableScheduleGroup> }
        </Stack>
    );
}
