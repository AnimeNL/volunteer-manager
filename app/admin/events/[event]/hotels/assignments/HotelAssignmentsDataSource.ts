// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { createDataSource, withContext, withRowModel } from '@app/admin/components/DataTable/server';
import { invalidateCache } from '@lib/cache';
import { processVolunteerCommunication } from '../../[team]/volunteers/dataSource';
import { requireAuthenticationWithEvent } from '@lib/auth';
import db, { tHotels, tHotelsBookings, tRoles, tTeams, tUsers, tUsersCommunication, tUsersEvents }
    from '@lib/database';

import { kCommunicationLanguage, kRegistrationStatus } from '@lib/database';
import { kEventTransformer } from '@app/admin/components/DataTable/server';

/**
 * Individual hotel assignment, either as a volunteer (`number`) or as an invitee (`string`).
 */
type HotelAssignment = number | string;

/**
 * Determines the intended assignments based on the given `row`. Only names will be consumed, which
 * will automatically be linked to users when they participate in the given `eventId`.
 */
async function determineAssignmentsFromRow(
    eventId: number,
    row: { firstName?: string | null; secondName?: string | null; thirdName?: string | null })
{
    const assignments: HotelAssignment[] = [];

    const names = [ row.firstName, row.secondName, row.thirdName ].filter(
        (name): name is string => !!name && name.trim().length > 0);
    if (!names.length)
        return assignments;

    const users = await db.selectFrom(tUsers)
        .innerJoin(tUsersEvents)
            .on(tUsersEvents.userId.equals(tUsers.userId))
                .and(tUsersEvents.eventId.equals(eventId))
                .and(tUsersEvents.registrationStatus.in([
                    kRegistrationStatus.Accepted,
                    kRegistrationStatus.Cancelled,
                ]))
        .where(tUsers.name.in(names))
        .select({
            userId: tUsers.userId,
            name: tUsers.name,
        })
        .executeSelectMany();

    const userMap = new Map(users.map(u => [ u.name, u.userId ]));
    for (const assignedName of names) {
        const userId = userMap.get(assignedName);
        assignments.push(userId ?? assignedName);
    }

    return assignments;
}

/**
 * Data source for managing the hotel room assignments for an event.
 */
export const assignmentsDataSource = createDataSource('admin/event/hotels/assignments', withContext({
    /**
     * Event for which hotel room assignments are being managed.
     */
    event: kEventTransformer,

}), withRowModel({
    /**
     * Unique ID of this booking in the database.
     */
    id: z.number(),

    /**
     * Name, user ID, team and communication metadata of the booking's first occupant.
     */
    firstName: z.string().nullish(),
    firstUserId: z.number().nullish(),
    firstTeam: z.string().nullish(),
    firstTeamId: z.number().nullish(),
    firstLanguage: z.enum(kCommunicationLanguage).nullish(),
    firstCommunication: z.record(z.string(), z.string()).optional(),

    /**
     * Name, user ID, team and communication metadata of the booking's second occupant.
     */
    secondName: z.string().nullish(),
    secondUserId: z.number().nullish(),
    secondTeam: z.string().nullish(),
    secondTeamId: z.number().nullish(),
    secondLanguage: z.enum(kCommunicationLanguage).nullish(),
    secondCommunication: z.record(z.string(), z.string()).optional(),

    /**
     * Name, user ID, team and communication metadata of the booking's third occupant.
     */
    thirdName: z.string().nullish(),
    thirdUserId: z.number().nullish(),
    thirdTeam: z.string().nullish(),
    thirdTeamId: z.number().nullish(),
    thirdLanguage: z.enum(kCommunicationLanguage).nullish(),
    thirdCommunication: z.record(z.string(), z.string()).optional(),

    /**
     * Reservation or booking number assigned by the hotel, if known.
     */
    reservation: z.string().nullish(),

    /**
     * ID and formatted label of the hotel room option associated with this booking.
     */
    hotelId: z.number().nullish(),
    hotelDescription: z.string().nullish(),

    /**
     * Date (YYYY-MM-DD) on which the assignees will be checking in.
     */
    checkIn: z.string().regex(/^\d{4}\-\d{2}\-\d{2}$/),

    /**
     * Date (YYYY-MM-DD) on which the assignees will be checking out.
     */
    checkOut: z.string().regex(/^\d{4}\-\d{2}\-\d{2}$/),

    /**
     * Whether the hotel booking has been confirmed.
     */
    confirmed: z.boolean(),

}), {
    sortable: [ 'firstName', 'checkIn', 'checkOut', 'confirmed', 'reservation', 'hotelId' ],

    async authorize(operation, props, context) {
        await requireAuthenticationWithEvent(
            props.authenticationContext, context.event.slug, 'event.hotels');
    },

    async create(partialRow, props, context) {
        if (!context.event.flags.enableHotel)
            notFound();

        if (!partialRow.firstName || !partialRow.hotelId || !partialRow.checkIn ||
            !partialRow.checkOut)
        {
            return false;  // required columns
        }

        const assignments = await determineAssignmentsFromRow(context.event.id, partialRow);

        const insertId = await db.insertInto(tHotelsBookings)
            .set({
                eventId: context.event.id,
                bookingHotelId: partialRow.hotelId,
                bookingCheckIn: Temporal.PlainDate.from(partialRow.checkIn),
                bookingCheckOut: Temporal.PlainDate.from(partialRow.checkOut),
                bookingFirstUserId: typeof assignments[0] === 'number' ? assignments[0] : null,
                bookingFirstName: typeof assignments[0] === 'string' ? assignments[0] : null,
                bookingSecondUserId: typeof assignments[1] === 'number' ? assignments[1] : null,
                bookingSecondName: typeof assignments[1] === 'string' ? assignments[1] : null,
                bookingThirdUserId: typeof assignments[2] === 'number' ? assignments[2] : null,
                bookingThirdName: typeof assignments[2] === 'string' ? assignments[2] : null,
                bookingReservation: partialRow.reservation?.trim() || null,
                bookingConfirmed: partialRow.confirmed ? db.currentZonedDateTime() : null,
            })
            .returningLastInsertedId()
            .executeInsert();

        LogBuilder.for('CreateHotelBooking')
            .withCondition(!!insertId)
            .withInitiatorUser(props.user)
            .withAffectedUser(typeof assignments[0] === 'number' ? assignments[0] : undefined)
            .record({
                event: context.event.shortName,
                owner: partialRow.firstName,
            });

        if (insertId)
            invalidateCache('event.hotels', { eventId: context.event.id });

        return !!insertId;
    },

    async delete(row, props, context) {
        if (!context.event.flags.enableHotel)
            notFound();

        const affectedRows = await db.update(tHotelsBookings)
            .set({
                bookingDeleted: db.currentZonedDateTime(),
            })
            .where(tHotelsBookings.bookingId.equals(row.id))
                .and(tHotelsBookings.eventId.equals(context.event.id))
                .and(tHotelsBookings.bookingDeleted.isNull())
            .executeUpdate();

        LogBuilder.for('DeleteHotelBooking')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .withAffectedUser(row.firstUserId ?? undefined)
            .withSeverity('Warning')
            .record({
                event: context.event.shortName,
                owner: row.firstName || 'Unassigned',
            });

        if (affectedRows > 0)
            invalidateCache('event.hotels', { eventId: context.event.id });

        return !!affectedRows;
    },

    async list(params, props, context) {
        if (!context.event.flags.enableHotel)
            notFound();

        const firstUserJoin = tUsers.forUseInLeftJoinAs('fu');
        const secondUserJoin = tUsers.forUseInLeftJoinAs('su');
        const thirdUserJoin = tUsers.forUseInLeftJoinAs('tu');

        const hotelsJoin = tHotels.forUseInLeftJoin();

        const sortField = params.sort.field === 'hotelId' ? 'hotelName' : params.sort.field;
        const jsSortFields = new Set([ 'firstName', 'secondName', 'thirdName', 'reservation' ]);
        const sortInJs = jsSortFields.has(sortField);

        const baseQuery = db.selectFrom(tHotelsBookings)
            .leftJoin(hotelsJoin)
                .on(hotelsJoin.hotelId.equals(tHotelsBookings.bookingHotelId))
            .leftJoin(firstUserJoin)
                .on(firstUserJoin.userId.equals(tHotelsBookings.bookingFirstUserId))
            .leftJoin(secondUserJoin)
                .on(secondUserJoin.userId.equals(tHotelsBookings.bookingSecondUserId))
            .leftJoin(thirdUserJoin)
                .on(thirdUserJoin.userId.equals(tHotelsBookings.bookingThirdUserId))
            .where(tHotelsBookings.eventId.equals(context.event.id))
                .and(tHotelsBookings.bookingDeleted.isNull())
            .select({
                id: tHotelsBookings.bookingId,

                firstBookingName: tHotelsBookings.bookingFirstName,
                firstUserName: firstUserJoin.name,
                firstUserId: tHotelsBookings.bookingFirstUserId,
                firstLanguage: firstUserJoin.language,

                secondBookingName: tHotelsBookings.bookingSecondName,
                secondUserName: secondUserJoin.name,
                secondUserId: tHotelsBookings.bookingSecondUserId,
                secondLanguage: secondUserJoin.language,

                thirdBookingName: tHotelsBookings.bookingThirdName,
                thirdUserName: thirdUserJoin.name,
                thirdUserId: tHotelsBookings.bookingThirdUserId,
                thirdLanguage: thirdUserJoin.language,

                reservation: tHotelsBookings.bookingReservation,

                hotelId: tHotelsBookings.bookingHotelId,
                hotelName: hotelsJoin.hotelName,
                roomName: hotelsJoin.hotelRoomName,

                checkIn: db.dateAsString(tHotelsBookings.bookingCheckIn),
                checkOut: db.dateAsString(tHotelsBookings.bookingCheckOut),
                confirmed: tHotelsBookings.bookingConfirmed.isNotNull(),
            });

        const mapBookingRow = (row: Awaited<ReturnType<typeof baseQuery.executeSelectMany>>[number]) => ({
            id: row.id,
            firstName: row.firstBookingName ?? row.firstUserName,
            firstUserId: row.firstUserId,
            firstLanguage: row.firstLanguage,
            secondName: row.secondBookingName ?? row.secondUserName,
            secondUserId: row.secondUserId,
            secondLanguage: row.secondLanguage,
            thirdName: row.thirdBookingName ?? row.thirdUserName,
            thirdUserId: row.thirdUserId,
            thirdLanguage: row.thirdLanguage,
            reservation: row.reservation,
            hotelId: row.hotelId,
            hotelName: row.hotelName,
            roomName: row.roomName,
            checkIn: row.checkIn,
            checkOut: row.checkOut,
            confirmed: row.confirmed,
        });

        let bookingCount: number;
        let bookingRows: ReturnType<typeof mapBookingRow>[];

        if (sortInJs) {
            const allRows = (await baseQuery
                .orderBy('confirmed', 'desc')
                    .orderBy('checkIn', 'asc')
                    .orderBy('checkOut', 'asc')
                    .orderBy('id', 'asc')
                .executeSelectMany()).map(mapBookingRow);

            const dir = params.sort.direction === 'desc' ? -1 : 1;
            const key = sortField as 'firstName' | 'secondName' | 'thirdName' | 'reservation';

            allRows.sort((lhs, rhs) => {
                if (lhs.confirmed !== rhs.confirmed)
                    return lhs.confirmed ? -1 : 1;

                const lhsVal = lhs[key] ?? '';
                const rhsVal = rhs[key] ?? '';
                if (lhsVal !== rhsVal)
                    return lhsVal.localeCompare(rhsVal) * dir;

                if (lhs.checkIn !== rhs.checkIn)
                    return lhs.checkIn.localeCompare(rhs.checkIn);
                if (lhs.checkOut !== rhs.checkOut)
                    return lhs.checkOut.localeCompare(rhs.checkOut);
                return lhs.id - rhs.id;
            });

            bookingCount = allRows.length;
            bookingRows = allRows.slice(params.page.offset, params.page.offset + params.page.limit);
        } else {
            const sqlSortField = sortField as
                'hotelName' | 'checkIn' | 'checkOut' | 'confirmed' | 'roomName';

            const page = await baseQuery
                .orderBy('confirmed', 'desc')
                    .orderBy(sqlSortField, params.sort.direction)
                    .orderBy('checkIn', 'asc')
                    .orderBy('checkOut', 'asc')
                    .orderBy('id', 'asc')
                .limit(params.page.limit)
                    .offset(params.page.offset)
                .executeSelectPage();

            bookingCount = page.count;
            bookingRows = page.data.map(mapBookingRow);
        }

        const bookings = { count: bookingCount, data: bookingRows };

        const userIds = new Set<number>();
        for (const booking of bookings.data) {
            if (booking.firstUserId)
                userIds.add(booking.firstUserId);
            if (booking.secondUserId)
                userIds.add(booking.secondUserId);
            if (booking.thirdUserId)
                userIds.add(booking.thirdUserId);
        }

        const volunteers = new Map<number, {
            communication: Record<string, string>;
            team: string;
            teamId: number;
        }>();

        if (userIds.size > 0) {
            const usersCommunicationJoin = tUsersCommunication.forUseInLeftJoin();

            const volunteerData = await db.selectFrom(tUsersEvents)
                .innerJoin(tRoles)
                    .on(tRoles.roleId.equals(tUsersEvents.roleId))
                .innerJoin(tTeams)
                    .on(tTeams.teamId.equals(tUsersEvents.teamId))
                .leftJoin(usersCommunicationJoin)
                    .on(usersCommunicationJoin.userId.equals(tUsersEvents.userId))
                        .and(usersCommunicationJoin.communicationEventId.equals(
                            tUsersEvents.eventId))
                        .and(usersCommunicationJoin.communicationPromptId.in([
                            'hotel-confirmation',
                            'hotel-payment-reminder',
                        ]))
                .where(tUsersEvents.eventId.equals(context.event.id))
                    .and(tUsersEvents.userId.in([ ...userIds ]))
                    .and(tUsersEvents.registrationStatus.in([
                        kRegistrationStatus.Accepted,
                        kRegistrationStatus.Cancelled,
                    ]))
                .select({
                    userId: tUsersEvents.userId,
                    team: tTeams.teamSlug,
                    teamId: tTeams.teamId,
                    accepted: tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted),
                    eligible: tUsersEvents.hotelEligible.valueWhenNull(tRoles.roleHotelEligible),
                    communication: db.aggregateAsArray({
                        promptId: usersCommunicationJoin.communicationPromptId,
                        date: usersCommunicationJoin.communicationDate,
                    }),
                })
                .groupBy(tUsersEvents.userId, tUsersEvents.teamId)
                .orderBy('accepted', 'asc')
                    .orderBy('eligible', 'asc')
                .executeSelectMany();

            for (const volunteer of volunteerData) {
                volunteers.set(volunteer.userId, {
                    ...volunteer,
                    communication: processVolunteerCommunication(volunteer.communication),
                });
            }
        }

        return {
            rowCount: bookings.count,
            rows: bookings.data.map(booking => {
                const firstVolunteer =
                    booking.firstUserId ? volunteers.get(booking.firstUserId) : undefined;
                const secondVolunteer =
                    booking.secondUserId ? volunteers.get(booking.secondUserId) : undefined;
                const thirdVolunteer =
                    booking.thirdUserId ? volunteers.get(booking.thirdUserId) : undefined;

                return {
                    ...booking,
                    firstTeam: firstVolunteer?.team,
                    firstTeamId: firstVolunteer?.teamId,
                    firstCommunication: firstVolunteer?.communication,

                    secondTeam: secondVolunteer?.team,
                    secondTeamId: secondVolunteer?.teamId,
                    secondCommunication: secondVolunteer?.communication,

                    thirdTeam: thirdVolunteer?.team,
                    thirdTeamId: thirdVolunteer?.teamId,
                    thirdCommunication: thirdVolunteer?.communication,

                    hotelDescription:
                        booking.hotelName && booking.roomName
                            ? `${booking.hotelName} (${booking.roomName})`
                            : 'Unassigned',
                    confirmed: !!booking.confirmed,
                };
            }),
        };
    },

    async update(row, previousRow, props, context) {
        if (!context.event.flags.enableHotel)
            notFound();

        const updatedAssignments = await determineAssignmentsFromRow(context.event.id, row);

        const affectedRows = await db.update(tHotelsBookings)
            .set({
                bookingHotelId: row.hotelId ?? null,
                bookingCheckIn: Temporal.PlainDate.from(row.checkIn),
                bookingCheckOut: Temporal.PlainDate.from(row.checkOut),

                bookingFirstUserId:
                    typeof updatedAssignments[0] === 'number' ? updatedAssignments[0] : null,
                bookingFirstName:
                    typeof updatedAssignments[0] === 'string' ? updatedAssignments[0] : null,

                bookingSecondUserId:
                    typeof updatedAssignments[1] === 'number' ? updatedAssignments[1] : null,
                bookingSecondName:
                    typeof updatedAssignments[1] === 'string' ? updatedAssignments[1] : null,

                bookingThirdUserId:
                    typeof updatedAssignments[2] === 'number' ? updatedAssignments[2] : null,
                bookingThirdName:
                    typeof updatedAssignments[2] === 'string' ? updatedAssignments[2] : null,

                bookingReservation: row.reservation?.trim() || null,

                bookingConfirmed:
                    previousRow.confirmed !== row.confirmed
                        ? (row.confirmed ? db.currentZonedDateTime() : null)
                        : undefined,
            })
            .where(tHotelsBookings.bookingId.equals(row.id))
                .and(tHotelsBookings.eventId.equals(context.event.id))
                .and(tHotelsBookings.bookingDeleted.isNull())
            .executeUpdate();

        LogBuilder.for('UpdateHotelBooking')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .withAffectedUser(
                typeof updatedAssignments[0] === 'number'
                    ? updatedAssignments[0]
                    : (previousRow.firstUserId ?? undefined))
            .record({
                event: context.event.shortName,
                owner: row.firstName || previousRow.firstName || 'Unassigned',
            });

        if (affectedRows > 0)
            invalidateCache('event.hotels', { eventId: context.event.id });

        return !!affectedRows;
    },
});
