// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { CachedEvent } from '@lib/cache';
import { Cache } from '@lib/cache';
import { isHttpUrl } from '../lib/format';
import db, { tHotels, tHotelsBookings, tUsers } from '@lib/database';

/**
 * Roommate sharing a confirmed hotel booking with the signed-in volunteer.
 */
interface HotelRoommate {
    name: string;
    userId?: number;
}

/**
 * Confirmed hotel room booking details for a volunteer participating in an event.
 */
interface VolunteerHotelBooking {
    checkIn: Temporal.PlainDate;
    checkOut: Temporal.PlainDate;
    hotelName: string;
    id: number;
    location?: string;
    reservation?: string;
    roomName: string;
    sharingWith: HotelRoommate[];
}

/**
 * Cached confirmed hotel booking row for an event prior to per-volunteer projection.
 */
interface CachedHotelBookingRow {
    checkIn: Temporal.PlainDate;
    checkOut: Temporal.PlainDate;
    firstName?: string;
    firstUserId?: number;
    hotelLocation?: string;
    hotelName: string;
    id: number;
    reservation?: string;
    roomName: string;
    secondName?: string;
    secondUserId?: number;
    thirdName?: string;
    thirdUserId?: number;
}

/**
 * Loads confirmed, non-deleted hotel bookings for `eventId` indexed by participating `userId`,
 * backed by the permanent `VolunteerPortal` cache and deduplicated per request via `React.cache`.
 */
const loadEventHotelBookings = cache(
    async (eventId: number): Promise<Map<number, CachedHotelBookingRow[]>> => {
        const bookings =
            await Cache.getInstance('VolunteerPortal')
                .getOrInsert<Map<number, CachedHotelBookingRow[]>>(
                    { eventId, type: 'hotels' },
                    async () => {
                        const firstUserJoin = tUsers.forUseInLeftJoinAs('fu');
                        const secondUserJoin = tUsers.forUseInLeftJoinAs('su');
                        const thirdUserJoin = tUsers.forUseInLeftJoinAs('tu');

                        const rows = await db.selectFrom(tHotelsBookings)
                            .innerJoin(tHotels)
                                .on(tHotels.hotelId.equals(tHotelsBookings.bookingHotelId)
                                    .and(tHotels.hotelRoomDeleted.isNull()))
                            .leftJoin(firstUserJoin)
                                .on(firstUserJoin.userId.equals(tHotelsBookings.bookingFirstUserId))
                            .leftJoin(secondUserJoin)
                                .on(secondUserJoin.userId.equals(
                                    tHotelsBookings.bookingSecondUserId))
                            .leftJoin(thirdUserJoin)
                                .on(thirdUserJoin.userId.equals(tHotelsBookings.bookingThirdUserId))
                            .where(tHotelsBookings.eventId.equals(eventId)
                                .and(tHotelsBookings.bookingConfirmed.isNotNull())
                                .and(tHotelsBookings.bookingDeleted.isNull()))
                            .select({
                                id: tHotelsBookings.bookingId,
                                checkIn: tHotelsBookings.bookingCheckIn,
                                checkOut: tHotelsBookings.bookingCheckOut,
                                hotelLocation: tHotels.hotelLocation,
                                hotelName: tHotels.hotelName,
                                reservation: tHotelsBookings.bookingReservation,
                                roomName: tHotels.hotelRoomName,
                                firstUserId: tHotelsBookings.bookingFirstUserId,
                                firstBookingName: tHotelsBookings.bookingFirstName,
                                firstUserName: firstUserJoin.name,
                                secondUserId: tHotelsBookings.bookingSecondUserId,
                                secondBookingName: tHotelsBookings.bookingSecondName,
                                secondUserName: secondUserJoin.name,
                                thirdUserId: tHotelsBookings.bookingThirdUserId,
                                thirdBookingName: tHotelsBookings.bookingThirdName,
                                thirdUserName: thirdUserJoin.name,
                            })
                            .orderBy('checkIn', 'asc')
                            .executeSelectMany();

                        const byUser = new Map<number, CachedHotelBookingRow[]>();
                        for (const row of rows) {
                            const entry: CachedHotelBookingRow = {
                                id: row.id,
                                checkIn: row.checkIn,
                                checkOut: row.checkOut,
                                hotelLocation: isHttpUrl(row.hotelLocation)
                                    ? row.hotelLocation
                                    : undefined,
                                hotelName: row.hotelName,
                                reservation: row.reservation,
                                roomName: row.roomName,
                                firstUserId: row.firstUserId,
                                firstName: row.firstBookingName ?? row.firstUserName,
                                secondUserId: row.secondUserId,
                                secondName: row.secondBookingName ?? row.secondUserName,
                                thirdUserId: row.thirdUserId,
                                thirdName: row.thirdBookingName ?? row.thirdUserName,
                            };

                            const userIds = new Set<number>();
                            if (row.firstUserId !== undefined)
                                userIds.add(row.firstUserId);
                            if (row.secondUserId !== undefined)
                                userIds.add(row.secondUserId);
                            if (row.thirdUserId !== undefined)
                                userIds.add(row.thirdUserId);

                            for (const userId of userIds) {
                                let list = byUser.get(userId);
                                if (!list) {
                                    list = [];
                                    byUser.set(userId, list);
                                }
                                list.push(entry);
                            }
                        }

                        return byUser;
                    });

        return bookings ?? new Map();
    });

/**
 * Returns confirmed hotel room bookings for `userId` in `event`, including basic room details and
 * the names of any roommates sharing each booking. Returns an empty array when hotel management is
 * disabled for the event or no confirmed bookings exist.
 */
export async function getVolunteerHotelBookings(
    event: Pick<CachedEvent, 'flags' | 'id'>, userId: number): Promise<VolunteerHotelBooking[]>
{
    if (!event.flags.enableHotel)
        return [];

    const rows = (await loadEventHotelBookings(event.id)).get(userId);
    if (!rows?.length)
        return [];

    return rows.map(row => {
        const sharingWith: HotelRoommate[] = [];
        if (row.firstUserId !== userId && row.firstName)
            sharingWith.push({ name: row.firstName, userId: row.firstUserId });
        if (row.secondUserId !== userId && row.secondName)
            sharingWith.push({ name: row.secondName, userId: row.secondUserId });
        if (row.thirdUserId !== userId && row.thirdName)
            sharingWith.push({ name: row.thirdName, userId: row.thirdUserId });

        return {
            checkIn: row.checkIn,
            checkOut: row.checkOut,
            hotelName: row.hotelName,
            id: row.id,
            location: row.hotelLocation,
            reservation: row.reservation,
            roomName: row.roomName,
            sharingWith,
        };
    });
}
