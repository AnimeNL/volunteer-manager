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
    guests: HotelRoommate[];
    hotelLocation?: string;
    hotelName: string;
    id: number;
    reservation?: string;
    roomName: string;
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
                        const first = tUsers.forUseInLeftJoinAs('fu');
                        const second = tUsers.forUseInLeftJoinAs('su');
                        const third = tUsers.forUseInLeftJoinAs('tu');

                        const rows = await db.selectFrom(tHotelsBookings)
                            .innerJoin(tHotels)
                                .on(tHotels.hotelId.equals(tHotelsBookings.bookingHotelId)
                                    .and(tHotels.hotelRoomDeleted.isNull()))
                            .leftJoin(first)
                                .on(first.userId.equals(tHotelsBookings.bookingFirstUserId))
                            .leftJoin(second)
                                .on(second.userId.equals(tHotelsBookings.bookingSecondUserId))
                            .leftJoin(third)
                                .on(third.userId.equals(tHotelsBookings.bookingThirdUserId))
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
                                firstUserName: first.name,
                                secondUserId: tHotelsBookings.bookingSecondUserId,
                                secondBookingName: tHotelsBookings.bookingSecondName,
                                secondUserName: second.name,
                                thirdUserId: tHotelsBookings.bookingThirdUserId,
                                thirdBookingName: tHotelsBookings.bookingThirdName,
                                thirdUserName: third.name,
                            })
                            .orderBy('checkIn', 'asc')
                            .executeSelectMany();

                        const byUser = new Map<number, CachedHotelBookingRow[]>();
                        for (const row of rows) {
                            const guests: HotelRoommate[] = [
                                { name: row.firstBookingName ?? row.firstUserName ?? '',
                                    userId: row.firstUserId },
                                { name: row.secondBookingName ?? row.secondUserName ?? '',
                                    userId: row.secondUserId },
                                { name: row.thirdBookingName ?? row.thirdUserName ?? '',
                                    userId: row.thirdUserId },
                            ];
                            const entry: CachedHotelBookingRow = {
                                id: row.id,
                                checkIn: row.checkIn,
                                checkOut: row.checkOut,
                                guests,
                                hotelLocation: isHttpUrl(row.hotelLocation)
                                    ? row.hotelLocation : undefined,
                                hotelName: row.hotelName,
                                reservation: row.reservation,
                                roomName: row.roomName,
                            };

                            const userIds = new Set(
                                guests.map(guest => guest.userId).filter(
                                    (id): id is number => id !== undefined));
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

    return rows.map(({ guests, hotelLocation, ...booking }) => ({
        ...booking,
        location: hotelLocation,
        sharingWith: guests.filter(guest => guest.userId !== userId && guest.name),
    }));
}
