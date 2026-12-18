// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { getHotelRooms } from './getHotelRooms';
import { getTrainings } from './getTrainings';
import { isAfter, isBefore } from '@lib/Temporal';
import db, { tEvents, tHotelsBookings, tRoles, tTrainings, tTrainingsAssignments, tUsersEvents,
    tUsersEventsPreferencesHotel, tUsersEventsPreferencesRefunds, tUsersEventsPreferencesTraining }
    from '@lib/database';

/**
 * Access state of a volunteer's preference form within its publication and availability window.
 */
type PreferenceAccessState = 'editable' | 'forbidden' | 'locked';

/**
 * Evaluates whether a volunteer may view or edit a preference form given its publication status,
 * availability window, confirmation lock, and whether the caller holds an admin override.
 */
function evaluatePreferenceWindow(options: {
    availability?: { start?: Temporal.ZonedDateTime; end?: Temporal.ZonedDateTime };
    canOverride: boolean;
    confirmed: boolean;
    currentTime: Temporal.ZonedDateTime;
    detailsPublished: boolean;
}): PreferenceAccessState {
    let locked = options.confirmed;

    if (!options.canOverride) {
        if (!options.detailsPublished || !options.availability?.start)
            return 'forbidden';

        if (isBefore(options.currentTime, options.availability.start))
            return 'forbidden';

        if (!!options.availability.end && isAfter(options.currentTime, options.availability.end))
            locked = true;
    }

    return locked ? 'locked' : 'editable';
}

/**
 * Fetches hotel preference settings, existing bookings, access state, and selectable rooms for a
 * volunteer. Returns `undefined` when hotel preferences are not enabled for the event.
 */
export async function getHotelPreferenceContext(options: {
    canOverride: boolean;
    eventId: number;
    teamId: number;
    userId: number;
}) {
    const currentTime = Temporal.Now.zonedDateTimeISO('utc');

    const hotelBookingsJoin = tHotelsBookings.forUseInLeftJoin();
    const preferencesHotelJoin = tUsersEventsPreferencesHotel.forUseInLeftJoin();

    const data = await db.selectFrom(tUsersEvents)
        .innerJoin(tEvents)
            .on(tEvents.eventId.equals(tUsersEvents.eventId))
        .innerJoin(tRoles)
            .on(tRoles.roleId.equals(tUsersEvents.roleId))
        .leftJoin(preferencesHotelJoin)
            .on(preferencesHotelJoin.userId.equals(tUsersEvents.userId)
                .and(preferencesHotelJoin.eventId.equals(tUsersEvents.eventId))
                .and(preferencesHotelJoin.preferenceVersionIsLatest.equals(true)))
        .leftJoin(hotelBookingsJoin)
            .on(hotelBookingsJoin.eventId.equals(tUsersEvents.eventId)
                .and(hotelBookingsJoin.bookingConfirmed.isNotNull())
                .and(hotelBookingsJoin.bookingDeleted.isNull())
                .and(hotelBookingsJoin.bookingFirstUserId.equals(tUsersEvents.userId).or(
                    hotelBookingsJoin.bookingSecondUserId.equals(tUsersEvents.userId)).or(
                    hotelBookingsJoin.bookingThirdUserId.equals(tUsersEvents.userId))))
        .where(tUsersEvents.userId.equals(options.userId)
            .and(tUsersEvents.eventId.equals(options.eventId))
            .and(tUsersEvents.teamId.equals(options.teamId)))
        .select({
            bookings: db.countDistinct(hotelBookingsJoin.bookingId),
            bookedRoomIds: db.aggregateAsArrayOfOneColumn(hotelBookingsJoin.bookingHotelId),
            preferences: {
                interested: preferencesHotelJoin.hotelInterested,
                roomId: preferencesHotelJoin.hotelRoomId,
                occupants: preferencesHotelJoin.hotelRoomOccupants,
                preferences: preferencesHotelJoin.hotelRoomPreferences,
                checkIn: db.dateAsString(preferencesHotelJoin.hotelCheckIn),
                checkOut: db.dateAsString(preferencesHotelJoin.hotelCheckOut),
            },
            settings: {
                availability: {
                    start: tEvents.hotelPreferencesStart,
                    end: tEvents.hotelPreferencesEnd,
                },
                detailsPublished: tEvents.hotelInformationPublished,
                eligible: tUsersEvents.hotelEligible.valueWhenNull(tRoles.roleHotelEligible),
                enabled: tEvents.hotelEnabled,
            },
        })
        .groupBy(tUsersEvents.userId)
        .executeSelectNoneOrOne();

    if (!data?.settings.enabled)
        return undefined;

    const accessState = evaluatePreferenceWindow({
        availability: data.settings.availability,
        canOverride: options.canOverride,
        confirmed: data.bookings > 0,
        currentTime,
        detailsPublished: data.settings.detailsPublished,
    });

    const availableRooms = await getHotelRooms(options.eventId);
    const rooms = availableRooms.filter(room => {
        if (!room.private)
            return true;

        return room.id === data.preferences?.roomId || data.bookedRoomIds.includes(room.id);
    });

    return {
        accessState,
        bookings: data.bookings,
        currentTime,
        preferences: data.preferences,
        rooms,
        settings: data.settings,
    };
}

/**
 * Fetches training preference settings, existing assignment, access state, and selectable training
 * sessions for a volunteer. Returns `undefined` when training preferences are not enabled.
 */
export async function getTrainingPreferenceContext(options: {
    canOverride: boolean;
    eventId: number;
    teamId: number;
    userId: number;
}) {
    const currentTime = Temporal.Now.zonedDateTimeISO('utc');

    const preferencesTrainingJoin = tUsersEventsPreferencesTraining.forUseInLeftJoin();
    const trainingsAssignmentsJoin = tTrainingsAssignments.forUseInLeftJoin();
    const trainingsJoin = tTrainings.forUseInLeftJoin();

    const data = await db.selectFrom(tUsersEvents)
        .innerJoin(tEvents)
            .on(tEvents.eventId.equals(tUsersEvents.eventId))
        .innerJoin(tRoles)
            .on(tRoles.roleId.equals(tUsersEvents.roleId))
        .leftJoin(trainingsAssignmentsJoin)
            .on(trainingsAssignmentsJoin.eventId.equals(tUsersEvents.eventId)
                .and(trainingsAssignmentsJoin.assignmentUserId.equals(tUsersEvents.userId)))
        .leftJoin(trainingsJoin)
            .on(trainingsJoin.trainingId.equals(trainingsAssignmentsJoin.assignmentTrainingId))
        .leftJoin(preferencesTrainingJoin)
            .on(preferencesTrainingJoin.userId.equals(tUsersEvents.userId)
                .and(preferencesTrainingJoin.eventId.equals(tUsersEvents.eventId))
                .and(preferencesTrainingJoin.preferenceVersionIsLatest.equals(true)))
        .where(tUsersEvents.userId.equals(options.userId)
            .and(tUsersEvents.eventId.equals(options.eventId))
            .and(tUsersEvents.teamId.equals(options.teamId)))
        .select({
            assignment: {
                confirmed: trainingsAssignmentsJoin.assignmentConfirmed,
                trainingId: trainingsAssignmentsJoin.assignmentTrainingId,
                training: {
                    address: trainingsJoin.trainingAddress,
                    start: trainingsJoin.trainingStart,
                    end: trainingsJoin.trainingEnd,
                },
            },
            preferences: {
                trainingId: preferencesTrainingJoin.trainingId,
            },
            settings: {
                availability: {
                    start: tEvents.trainingPreferencesStart,
                    end: tEvents.trainingPreferencesEnd,
                },
                detailsPublished: tEvents.trainingInformationPublished,
                eligible: tUsersEvents.trainingEligible.valueWhenNull(tRoles.roleTrainingEligible),
                enabled: tEvents.trainingEnabled,
                timezone: tEvents.eventTimezone,
            },
        })
        .executeSelectNoneOrOne();

    if (!data?.settings.enabled)
        return undefined;

    const accessState = evaluatePreferenceWindow({
        availability: data.settings.availability,
        canOverride: options.canOverride,
        confirmed: !!data.assignment?.confirmed,
        currentTime,
        detailsPublished: data.settings.detailsPublished,
    });

    const trainings = await getTrainings(options.eventId);

    return {
        accessState,
        assignment: data.assignment,
        currentTime,
        preferences: data.preferences,
        settings: data.settings,
        trainings,
    };
}

/**
 * State of a volunteer's ticket refund request within the event's refund request window.
 */
type RefundPreferenceState = 'available' | 'requested' | 'too-early' | 'too-late' | 'unavailable';

/**
 * Fetches the volunteer's latest refund request, the event's refund request window, and the
 * derived availability state.
 */
export async function getRefundPreferenceContext(options: {
    eventId: number;
    userId: number;
}) {
    const [ request, refundAvailability ] = await Promise.all([
        db.selectFrom(tUsersEventsPreferencesRefunds)
            .where(tUsersEventsPreferencesRefunds.userId.equals(options.userId)
                .and(tUsersEventsPreferencesRefunds.eventId.equals(options.eventId))
                .and(tUsersEventsPreferencesRefunds.preferenceVersionIsLatest.equals(true)))
            .select({
                accountName: tUsersEventsPreferencesRefunds.refundAccountName,
                accountIban: tUsersEventsPreferencesRefunds.refundAccountIban,
                ticketNumber: tUsersEventsPreferencesRefunds.refundTicketNumber,
            })
            .executeSelectNoneOrOne(),
        db.selectFrom(tEvents)
            .where(tEvents.eventId.equals(options.eventId))
            .select({
                refundRequestsStart: tEvents.refundRequestsStart,
                refundRequestsEnd: tEvents.refundRequestsEnd,
            })
            .executeSelectOne(),
    ]);

    const { refundRequestsStart, refundRequestsEnd } = refundAvailability;

    let state: RefundPreferenceState;
    if (!refundRequestsStart || !refundRequestsEnd) {
        state = 'unavailable';
    } else if (!!request) {
        state = 'requested';
    } else {
        const now = Temporal.Now.zonedDateTimeISO('UTC');
        if (isBefore(now, refundRequestsStart))
            state = 'too-early';
        else if (isAfter(now, refundRequestsEnd))
            state = 'too-late';
        else
            state = 'available';
    }

    return {
        refundRequestsEnd,
        refundRequestsStart,
        request,
        state,
    };
}
