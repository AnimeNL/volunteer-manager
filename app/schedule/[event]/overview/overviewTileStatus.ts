// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { CachedEvent } from '@lib/cache';
import { EventTickets } from '../events/EventTickets';
import { getVolunteerHotelBookings } from '../hotel/hotelData';
import { readUserSettings } from '@lib/UserSettings';

import { kDismissibleOverviewTileSettings } from '../Constants';

/**
 * Request-cached status of dismissible overview tiles (hotel booking and festival ticket) shared
 * between the schedule layout app bar and the overview landing page.
 */
export const getVolunteerOverviewTileStatus = cache(
    async (event: CachedEvent, userId: number) => {
        const [ hotelBookings, ticket, userSettings ] = await Promise.all([
            getVolunteerHotelBookings(event, userId),
            new EventTickets(event).getVolunteerTicket(userId),
            readUserSettings(userId, [
                kDismissibleOverviewTileSettings.hotel,
                kDismissibleOverviewTileSettings.ticket,
            ], /* disableFallback= */ true),
        ]);

        return {
            hotelBookings,
            hotelDismissed: !!userSettings[kDismissibleOverviewTileSettings.hotel],
            ticket,
            ticketDismissed: !!userSettings[kDismissibleOverviewTileSettings.ticket],
        };
    });
