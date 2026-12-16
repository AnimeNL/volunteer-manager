// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Suspense } from 'react';
import { notFound } from 'next/navigation';

import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import ScheduleIcon from '@mui/icons-material/Schedule';

import type { CachedEvent } from '@lib/cache';
import type { CommunicationLanguage } from '@lib/database';
import type { ServerAction } from '@lib/serverAction';
import type { TimelineEvent } from '@app/admin/components/Timeline';
import { ActionBar } from '@app/admin/components/ActionBar';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { SectionLoading } from '@app/admin/components/SectionLoading';
import { StatusTile } from './StatusTile';
import { VolunteerChangeRoleQuickAction } from './VolunteerChangeRoleQuickAction';
import { VolunteerChangeTeamQuickAction } from './VolunteerChangeTeamQuickAction';
import { VolunteerContactSection } from './VolunteerContactSection';
import { VolunteerIdentitySection } from './VolunteerIdentitySection';
import { VolunteerQuickActions } from './VolunteerQuickActions';
import { VolunteerSchedule } from './VolunteerSchedule';
import { VolunteerTicketManager, type VolunteerTicketManagerEvent }
    from '@app/admin/lib/VolunteerTicketManager';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { createTicketService } from '@lib/tickets';
import { getBlobUrl } from '@lib/database/BlobStore';
import { getShiftsForEvent } from '@app/admin/lib/getShiftsForEvent';
import { parseIdParam } from '@app/admin/lib/parseIdParam';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { tEvents, tEventsTeams, tHotelsBookings, tRoles, tSchedule, tShifts, tStorage, tTeams,
    tTeamsRoles, tTrainingsAssignments, tUsers, tUsersEvents, tUsersEventsPreferencesHotel,
    tUsersEventsPreferencesTraining }
    from '@lib/database';

import { kRegistrationStatus } from '@lib/database';

import * as actions from './VolunteerActions';

/**
 * Page displaying the basic information and metadata associated with a volunteer.
 */
export default async function EventTeamVolunteerPage(
    props: PageProps<'/admin/events/[event]/[team]/volunteers/[volunteer]'>)
{
    const { access, event, team } = await requireAuthenticationWithEventAndTeam(props, {
        permission: 'volunteers.participation',
        operation: 'read',
    });

    const id = parseIdParam((await props.params).volunteer);

    // ---------------------------------------------------------------------------------------------

    const storageJoin = tStorage.forUseInLeftJoin();

    const volunteer = await db.selectFrom(tUsersEvents)
        .innerJoin(tRoles)
            .on(tRoles.roleId.equals(tUsersEvents.roleId))
        .innerJoin(tUsers)
            .on(tUsers.userId.equals(tUsersEvents.userId))
        .leftJoin(storageJoin)
            .on(storageJoin.fileId.equals(tUsers.avatarId))
        .where(tUsersEvents.eventId.equals(event.id))
            .and(tUsersEvents.teamId.equals(team.id))
            .and(tUsersEvents.userId.equals(id))
            .and(tUsersEvents.registrationStatus.in([ 'Accepted', 'Cancelled' ]))
        .select({
            id: tUsers.userId,
            name: tUsers.name,
            firstName: tUsers.displayName.valueWhenNull(tUsers.firstName),
            avatarHash: storageJoin.fileHash,
            email: tUsers.username,
            language: tUsers.language,
            notes: tUsersEvents.registrationNotes,
            phoneNumber: tUsers.phoneNumber,
            role: tRoles.roleName,
            roleHotelEligible: tRoles.roleHotelEligible,
            roleId: tUsersEvents.roleId,
            roleTrainingEligible: tRoles.roleTrainingEligible,
            status: tUsersEvents.registrationStatus,

            overrides: {
                timeslotLimit: tUsersEvents.availabilityEventLimit,
                hotelEligible: tUsersEvents.hotelEligible,
                trainingEligible: tUsersEvents.trainingEligible,
            },
        })
        .executeSelectNoneOrOne();

    if (!volunteer)
        notFound();

    const accountLink = access.can('organisation.accounts', 'read')
        ? `/admin/organisation/accounts/${volunteer.id}`
        : undefined;

    const accessScope = { event: event.slug, team: team.slug };

    const canUpdateOverrides = access.can('volunteers.participation-overrides', accessScope);
    const canUpdateParticipation = access.can('volunteers.participation', 'update', accessScope);

    const canDoAnything = canUpdateParticipation || canUpdateOverrides;

    const cancelFn = (canUpdateParticipation && volunteer.status !== 'Cancelled')
        ? actions.updateVolunteerStatus.bind(
            null, volunteer.id, event.slug, team.slug, kRegistrationStatus.Cancelled)
        : undefined;

    const reinstateFn = (canUpdateParticipation && volunteer.status !== 'Accepted')
        ? actions.updateVolunteerStatus.bind(
            null, volunteer.id, event.slug, team.slug, kRegistrationStatus.Accepted)
        : undefined;

    const changeRoleFn = canUpdateParticipation
        ? actions.changeRole.bind(null, volunteer.id, event.slug, team.slug)
        : undefined;

    const changeTeamFn = canUpdateParticipation
        ? actions.changeTeam.bind(null, volunteer.id, event.slug, team.slug)
        : undefined;

    const manageOverridesFn = canUpdateOverrides
        ? actions.updateOverrides.bind(null, volunteer.id, event.slug, team.slug)
        : undefined;

    const updateNotesFn = canUpdateParticipation
        ? actions.updateNotes.bind(null, volunteer.id, event.slug, team.slug)
        : undefined!;

    // ---------------------------------------------------------------------------------------------

    const canManageHotels = access.can('event.hotels', { event: event.slug });
    const hotelEligible =
        event.flags.enableHotel &&
        !!(volunteer.overrides?.hotelEligible ?? volunteer.roleHotelEligible);

    const hotelStatus = (
        <HotelStatusTile canManageHotels={canManageHotels} eligible={hotelEligible}
                         event={event.id} user={volunteer.id} />
    );

    const ticketService = await createTicketService(event.id);
    const ticketStatus = ticketService?.capabilities.canManageVolunteerTickets
        ? <TicketStatusTile event={event} service={ticketService} user={volunteer.id} />
        : undefined;

    const canManageTrainings = access.can('event.trainings', { event: event.slug });
    const trainingEligible =
        event.flags.enableTraining &&
        !!(volunteer.overrides?.trainingEligible ?? volunteer.roleTrainingEligible);

    const trainingStatus = event.flags.enableTraining
        ? <TrainingStatusTile canManageTrainings={canManageTrainings} eligible={trainingEligible}
                              event={event.id} user={volunteer.id} />
        : undefined;

    // ---------------------------------------------------------------------------------------------

    return (
        <>
            <Section icon={ <PersonOutlinedIcon color="primary" /> } title={volunteer.name}
                     limited={!canUpdateParticipation}
                     breadcrumbs={[
                         { label: event.shortName, href: `/admin/events/${event.slug}` },
                         { label: team.title, href: `/admin/events/${event.slug}/${team.slug}` },
                         {
                             label: 'Volunteers',
                             href: `/admin/events/${event.slug}/${team.slug}/volunteers`,
                         },
                         { label: volunteer.name },
                     ]}>
                <SectionIntroduction>
                    Overview of {volunteer.name}'s participation in {event.shortName}.
                </SectionIntroduction>
            </Section>
            <Section noHeader tabs>
                { !canDoAnything &&
                    <Alert severity="warning" variant="outlined">
                        You do not have permission to make changes to this volunteer. Contact a
                        Staff member for assistance if you need to.
                    </Alert> }
                { !!canDoAnything &&
                    <ActionBar>
                        { !!changeRoleFn &&
                            <Suspense fallback={null}>
                                <VolunteerChangeRoleAction action={changeRoleFn}
                                                           currentRoleId={volunteer.roleId}
                                                           firstName={volunteer.firstName}
                                                           teamId={team.id} />
                            </Suspense> }
                        { !!changeTeamFn &&
                            <Suspense fallback={null}>
                                <VolunteerChangeTeamAction action={changeTeamFn}
                                                           currentTeamId={team.id}
                                                           eventId={event.id}
                                                           volunteer={volunteer} />
                            </Suspense> }
                        <VolunteerQuickActions cancelFn={cancelFn}
                                               eventId={event.id}
                                               manageOverrides={volunteer.overrides && {
                                                   timeslotLimit: volunteer.overrides.timeslotLimit,
                                                   hotelEligible:
                                                       volunteer.overrides.hotelEligible !== undefined
                                                           ? Number(volunteer.overrides.hotelEligible)
                                                           : undefined,
                                                   trainingEligible:
                                                       volunteer.overrides.trainingEligible !== undefined
                                                           ? Number(volunteer.overrides.trainingEligible)
                                                           : undefined,
                                               }}
                                               manageOverridesFn={manageOverridesFn}
                                               reinstateFn={reinstateFn}
                                               teamId={team.id}
                                               volunteer={volunteer} />
                    </ActionBar> }
            </Section>

            <VolunteerIdentitySection action={updateNotesFn} notes={volunteer.notes}
                                      details={{
                                          accountLink,
                                          avatar: getBlobUrl(volunteer.avatarHash),
                                          cancelled: volunteer.status !== 'Accepted',
                                          email: volunteer.email,
                                          name: volunteer.name,
                                          phoneNumber: volunteer.phoneNumber,
                                          role: volunteer.role,
                                      }} />

            <VolunteerContactSection event={event} team={team} user={{
                id: volunteer.id,
                name: volunteer.name,
            }} />

            <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, md: 6, lg: 4 }}>
                    <Suspense fallback={
                        <StatusTile title="Hotel booking" type="hotel" />
                    }>
                        {hotelStatus}
                    </Suspense>
                </Grid>
                { !!ticketStatus &&
                    <Grid size={{ xs: 12, md: 6, lg: 4 }}>
                        <Suspense fallback={
                            <StatusTile title="Festival ticket" type="ticket" />
                        }>
                            {ticketStatus}
                        </Suspense>
                    </Grid> }
                { !!trainingStatus &&
                    <Grid size={{ xs: 12, md: 6, lg: 4 }}>
                        <Suspense fallback={
                            <StatusTile title="Training" type="training" />
                        }>
                            {trainingStatus}
                        </Suspense>
                    </Grid> }
            </Grid>

            <Suspense fallback={
                <Section icon={ <ScheduleIcon /> } title="Schedule">
                    <SectionLoading />
                </Section>
            }>
                <VolunteerScheduleSection event={event} volunteerId={volunteer.id} />
            </Suspense>
        </>
    );
}

// -------------------------------------------------------------------------------------------------

/**
 * Props accepted by the <VolunteerChangeRoleAction> component.
 */
interface VolunteerChangeRoleActionProps {
    /**
     * Server Action to execute when changing the volunteer's role.
     */
    action: ServerAction<{ role: number }>;

    /**
     * Unique ID of the role the volunteer currently holds.
     */
    currentRoleId: number;

    /**
     * First name of the volunteer, to contextualise warnings.
     */
    firstName: string;

    /**
     * Unique ID of the team for which roles should be obtained.
     */
    teamId: number;
}

/**
 * Async subcomponent that queries team-specific roles for the Change Role quick action.
 */
async function VolunteerChangeRoleAction(props: VolunteerChangeRoleActionProps) {
    const roles = await db.selectFrom(tTeamsRoles)
        .innerJoin(tRoles)
            .on(tRoles.roleId.equals(tTeamsRoles.roleId))
        .where(tTeamsRoles.teamId.equals(props.teamId))
        .select({
            id: tRoles.roleId,
            label: tRoles.roleName,
            privilegeWarning: tRoles.rolePermissionGrant.isNotNull(),
        })
        .orderBy(tRoles.roleOrder, 'asc')
        .executeSelectMany();

    return (
        <VolunteerChangeRoleQuickAction action={props.action}
                                        currentRole={props.currentRoleId}
                                        firstName={props.firstName}
                                        roles={roles} />
    );
}

/**
 * Props accepted by the <VolunteerChangeTeamAction> component.
 */
interface VolunteerChangeTeamActionProps {
    /**
     * Server Action to execute when changing the volunteer's team.
     */
    action: ServerAction<{ message?: string; subject?: string; team: string }>;

    /**
     * Unique ID of the team that the volunteer currently participates in.
     */
    currentTeamId: number;

    /**
     * Unique ID of the event for which the teams should be retrieved.
     */
    eventId: number;

    /**
     * The volunteer for whom the team is being changed.
     */
    volunteer: {
        id: number;
        firstName: string;
        language?: CommunicationLanguage;
    };
}

/**
 * Async subcomponent that queries event teams for the Change Team quick action.
 */
async function VolunteerChangeTeamAction(props: VolunteerChangeTeamActionProps) {
    const usersEventsJoin = tUsersEvents.forUseInLeftJoin();

    const teams = await db.selectFrom(tEvents)
        .innerJoin(tEventsTeams)
            .on(tEventsTeams.eventId.equals(tEvents.eventId))
                .and(tEventsTeams.enableTeam.equals(true))
        .innerJoin(tTeams)
            .on(tTeams.teamId.equals(tEventsTeams.teamId))
        .innerJoin(tTeamsRoles)
            .on(tTeamsRoles.teamId.equals(tTeams.teamId))
                .and(tTeamsRoles.roleDefault.equals(true))
        .leftJoin(usersEventsJoin)
            .on(usersEventsJoin.eventId.equals(tEvents.eventId))
                .and(usersEventsJoin.teamId.equals(tEventsTeams.teamId))
                .and(usersEventsJoin.userId.equals(props.volunteer.id))
        .where(tEvents.eventId.equals(props.eventId))
        .select({
            id: tTeams.teamId,
            colour: tTeams.teamColourLightTheme,
            name: tTeams.teamName,
            slug: tTeams.teamSlug,
            status: usersEventsJoin.registrationStatus,
        })
        .orderBy(tTeams.teamName, 'asc')
        .executeSelectMany();

    return (
        <VolunteerChangeTeamQuickAction action={props.action}
                                        currentTeamId={props.currentTeamId}
                                        eventId={props.eventId}
                                        teams={teams}
                                        volunteer={props.volunteer} />
    );
}

/**
 * Props accepted by the <VolunteerScheduleSection> component.
 */
interface VolunteerScheduleSectionProps {
    /**
     * Information about the event this volunteer will participate in.
     */
    event: CachedEvent;

    /**
     * Unique ID of the volunteer whose schedule should be displayed.
     */
    volunteerId: number;
}

/**
 * Async subcomponent that queries shift schedules and renders the timeline section.
 */
async function VolunteerScheduleSection(props: VolunteerScheduleSectionProps) {
    const { event, volunteerId } = props;

    const scheduledShifts = await db.selectFrom(tSchedule)
        .innerJoin(tShifts)
            .on(tShifts.shiftId.equals(tSchedule.shiftId))
        .innerJoin(tTeams)
            .on(tTeams.teamId.equals(tShifts.teamId))
        .where(tSchedule.eventId.equals(event.id))
            .and(tSchedule.userId.equals(volunteerId))
            .and(tSchedule.shiftId.isNotNull())
            .and(tSchedule.scheduleDeleted.isNull())
        .select({
            id: tSchedule.scheduleId,
            start: tSchedule.scheduleTimeStart,
            end: tSchedule.scheduleTimeEnd,
            title: tShifts.shiftName,

            shiftId: tSchedule.shiftId,
            shiftTeam: tTeams.teamSlug,
        })
        .executeSelectMany();

    if (!scheduledShifts.length)
        return null;

    const schedule: TimelineEvent[] = [];
    const shifts = await getShiftsForEvent(event.id, event.integrations?.anPlanFestivalId);
    const shiftMap = new Map(shifts.map(shift => ([ shift.id, shift.colour ])));

    for (const scheduledShift of scheduledShifts) {
        schedule.push({
            id: scheduledShift.id,
            start: scheduledShift.start.toString({ timeZoneName: 'never' }),
            end: scheduledShift.end.toString({ timeZoneName: 'never' }),
            color: shiftMap.get(scheduledShift.shiftId!),
            title: scheduledShift.title,

            // Private data to enable double clicking on shift entries:
            animeConShiftId: scheduledShift.shiftId!,
            animeConShiftTeam: scheduledShift.shiftTeam,
        });
    }

    const scheduleEvent = {
        startTime: event.startTime.toString(),
        endTime: event.endTime.toString(),
        timezone: event.timeZone,
    };

    const scheduleSubtitle = `${schedule.length} shift${schedule.length !== 1 ? 's' : ''}`;

    return (
        <Section icon={ <ScheduleIcon /> } title="Schedule" subtitle={scheduleSubtitle}>
            <VolunteerSchedule event={scheduleEvent} schedule={schedule} />
        </Section>
    );
}

// -------------------------------------------------------------------------------------------------

/**
 * Props accepted by the <HotelStatusTile> component.
 */
interface HotelStatusTileProps {
    /**
     * Whether the signed-in user has permission to manage hotel assignments.
     */
    canManageHotels: boolean;

    /**
     * Whether the volunteer is eligible for a hotel room during this event.
     */
    eligible: boolean;

    /**
     * Unique ID of the event.
     */
    event: number;

    /**
     * Unique ID of the volunteer.
     */
    user: number;
}

/**
 * Tile that displays the status of a volunteer's hotel booking preferences and assignments.
 */
async function HotelStatusTile(props: HotelStatusTileProps) {
    const [ bookings, interested ] = await Promise.all([
        db.selectFrom(tHotelsBookings)
            .where(tHotelsBookings.eventId.equals(props.event))
                .and(tHotelsBookings.bookingDeleted.isNull())
                .and(tHotelsBookings.bookingFirstUserId.equals(props.user).or(
                    tHotelsBookings.bookingSecondUserId.equals(props.user)).or(
                    tHotelsBookings.bookingThirdUserId.equals(props.user)))
            .select({
                confirmed: tHotelsBookings.bookingConfirmed.isNotNull(),
            })
            .executeSelectMany(),

        db.selectFrom(tUsersEventsPreferencesHotel)
            .where(tUsersEventsPreferencesHotel.userId.equals(props.user))
                .and(tUsersEventsPreferencesHotel.eventId.equals(props.event))
                .and(tUsersEventsPreferencesHotel.preferenceVersionIsLatest.equals(true))
            .selectOneColumn(tUsersEventsPreferencesHotel.hotelInterested)
            .executeSelectNoneOrOne(),
    ]);

    let statusChip: React.ReactNode;
    let statusChipLink: boolean = false;

    if (bookings.some(booking => booking.confirmed)) {
        statusChip = <Chip color="success" label="Confirmed" size="small" />;
        statusChipLink = true;
    } else if (bookings.length > 0 || interested === true) {
        statusChip = <Chip color="warning" label="Requested" size="small" />;
        statusChipLink = true;
    } else if (interested === false) {
        statusChip = <Chip color="default" label="Declined" size="small" />;
    } else if (props.eligible) {
        statusChip = <Chip color="warning" label="Pending" size="small" />;
    } else {
        statusChip = <Chip color="default" label="Not applicable" size="small" />;
    }

    const href = (statusChipLink && props.canManageHotels)
        ? '../../hotels/assignments'
        : undefined;

    return (
        <StatusTile href={href} title="Hotel booking" type="hotel">
            {statusChip}
        </StatusTile>
    );
}

/**
 * Tile that displays the status of a volunteer's ticket, which we intend to grant (automatically)
 * before the festival starts.
 */
async function TicketStatusTile(props: {
    event: VolunteerTicketManagerEvent;
    service: Awaited<ReturnType<typeof createTicketService>>;
    user: number;
}) {
    const ticket = await new VolunteerTicketManager(props.event, props.service)
        .hasActiveTicket(props.user);

    const href = ticket ? `../../tickets/volunteers/${props.user}` : undefined;

    return (
        <StatusTile href={href} title="Festival ticket" type="ticket">
            { ticket && <Chip color="success" label="Issued" size="small" /> }
            { !ticket && <Chip color="warning" label="Pending" size="small" /> }
        </StatusTile>
    );
}

/**
 * Props accepted by the <TrainingStatusTile> component.
 */
interface TrainingStatusTileProps {
    /**
     * Whether the signed-in user has permission to manage training assignments.
     */
    canManageTrainings: boolean;

    /**
     * Whether the volunteer is eligible to participate in training for this event.
     */
    eligible: boolean;

    /**
     * Unique ID of the event.
     */
    event: number;

    /**
     * Unique ID of the volunteer.
     */
    user: number;
}

/**
 * Tile that displays the status of a volunteer's training preferences and assignments.
 */
async function TrainingStatusTile(props: TrainingStatusTileProps) {
    const [ assignment, preference ] = await Promise.all([
        db.selectFrom(tTrainingsAssignments)
            .where(tTrainingsAssignments.eventId.equals(props.event))
                .and(tTrainingsAssignments.assignmentUserId.equals(props.user))
            .select({
                confirmed: tTrainingsAssignments.assignmentConfirmed.equals(/* true= */ 1),
                updated: tTrainingsAssignments.assignmentUpdated.isNotNull(),
            })
            .executeSelectNoneOrOne(),

        db.selectFrom(tUsersEventsPreferencesTraining)
            .where(tUsersEventsPreferencesTraining.userId.equals(props.user))
                .and(tUsersEventsPreferencesTraining.eventId.equals(props.event))
                .and(tUsersEventsPreferencesTraining.preferenceVersionIsLatest.equals(true))
            .selectOneColumn(tUsersEventsPreferencesTraining.trainingId)
            .executeSelectNoneOrOne(),
    ]);

    let statusChip: React.ReactNode;
    let statusChipLink: boolean = false;

    if (assignment?.confirmed) {
        statusChip = <Chip color="success" label="Confirmed" size="small" />;
        statusChipLink = true;
    } else if (!props.eligible) {
        statusChip = <Chip color="default" label="Not applicable" size="small" />;
    } else if (assignment?.updated || preference !== undefined) {
        statusChip = <Chip color="warning" label="Requested" size="small" />;
        statusChipLink = true;
    } else {
        statusChip = <Chip color="warning" label="Pending" size="small" />;
    }

    const href = (statusChipLink && props.canManageTrainings)
        ? '../../training/assignments'
        : undefined;

    return (
        <StatusTile href={href} title="Training" type="training">
            {statusChip}
        </StatusTile>
    );
}

// -------------------------------------------------------------------------------------------------

export const generateMetadata =
    createGenerateMetadataFn({ user: 'volunteer' }, 'Volunteers', { team: 'team' },
                             { event: 'event' });
