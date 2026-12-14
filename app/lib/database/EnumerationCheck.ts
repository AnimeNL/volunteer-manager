// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { LogSeverity as ErrorLogSeverity } from '@lib/ErrorLog';

import type { AreaType } from './scheme/ActivitiesAreasTable';
import type { LocationType } from './scheme/ActivitiesLocationsTable';
import type { TimeslotType } from './scheme/ActivitiesTimeslotsTable';
import type { ErrorSeverity } from './scheme/ErrorLogsTable';
import type { LogSeverity } from './scheme/LogsTable';
import type { PublicationSubscriptionType } from './scheme/SubscriptionsPublicationsTable';
import type { TicketProvider } from './scheme/UsersEventsTicketsTable';
import type { VendorShirtFit, VendorShirtSize } from './scheme/VendorsTable';
import { type ActivityType, kActivityType } from './scheme/ActivitiesTable';
import { type Mutation, kMutation } from './scheme/ActivitiesLogsTable';
import { type SaleCategory, kSaleCategory } from './scheme/EventsSalesConfigurationTable';
import { type EventTicketCategory, kEventTicketCategory }
    from './scheme/EventsTicketsConfigurationTable';
import { type TicketsProvider, kTicketsProvider } from './scheme/EventsTable';
import { type Mutation as ScheduleMutation, kMutation as kScheduleMutation }
    from './scheme/ScheduleLogsTable';
import { type SubscriptionType, kSubscriptionType } from './scheme/SubscriptionsTable';
import {
    type ParticipationTshirtFit,
    type ParticipationTshirtSize,
    kParticipationTshirtFit,
    kParticipationTshirtSize,
} from './scheme/UsersEventsPreferencesParticipationTable';

/**
 * Compile-time assertion that two string literal union types are identical.
 */
type AssertEqual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;

/**
 * Compile-time assertion that `Sub` is assignable to (a subset of) `Super`.
 */
type AssertSubset<Sub, Super> = [Sub] extends [Super] ? true : never;

/**
 * Compile-time checks verifying that shared and subset enumerations stay in sync across tables.
 */
export type _EnumerationChecks = [
    AssertEqual<ActivityType, AreaType>,
    AssertEqual<ActivityType, LocationType>,
    AssertEqual<ActivityType, TimeslotType>,
    AssertEqual<ParticipationTshirtSize, VendorShirtSize>,
    AssertEqual<ParticipationTshirtFit, VendorShirtFit>,
    AssertEqual<TicketsProvider, TicketProvider>,
    AssertEqual<SubscriptionType, PublicationSubscriptionType>,
    AssertEqual<LogSeverity, ErrorSeverity>,
    AssertEqual<LogSeverity, ErrorLogSeverity>,
    AssertSubset<ScheduleMutation, Mutation>,
    AssertSubset<SaleCategory, EventTicketCategory>,
];

export {
    type ActivityType,
    type EventTicketCategory,
    type Mutation,
    type ScheduleMutation,
    type SubscriptionType,
    kActivityType,
    kEventTicketCategory,
    kMutation,
    kScheduleMutation,
    kSubscriptionType,
};

export {
    type ParticipationTshirtFit as ShirtFit,
    type ParticipationTshirtSize as ShirtSize,
    type SaleCategory as EventSaleCategory,
    type TicketsProvider as EventTicketProvider,
    kParticipationTshirtFit as kShirtFit,
    kParticipationTshirtSize as kShirtSize,
    kSaleCategory as kEventSaleCategory,
    kTicketsProvider as kEventTicketProvider,
};
