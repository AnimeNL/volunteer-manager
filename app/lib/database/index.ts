// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { UsersTable } from './scheme/UsersTable';

export { tActivities } from './scheme/ActivitiesTable';
export { tActivitiesAreas } from './scheme/ActivitiesAreasTable';
export { tActivitiesLocations } from './scheme/ActivitiesLocationsTable';
export { tActivitiesLogs } from './scheme/ActivitiesLogsTable';
export { tActivitiesTimeslots } from './scheme/ActivitiesTimeslotsTable';
export { tContentCategory as tContentCategories } from './scheme/ContentCategoryTable';  // fixme
export { tContent } from './scheme/ContentTable';
export { tDisplays } from './scheme/DisplaysTable';
export { tDisplaysRequests } from './scheme/DisplaysRequestsTable';
export { tDutyBookViewers } from './scheme/DutyBookViewersTable';
export { tDutyBook } from './scheme/DutyBookTable';
export { tEmailAccounts } from './scheme/EmailAccountsTable';
export { tEmailAccountsPermissions } from './scheme/EmailAccountsPermissionsTable';
export { tEnvironments } from './scheme/EnvironmentsTable';
export { tEnvironmentsEvents } from './scheme/EnvironmentsEventsTable';
export { tErrorLogs } from './scheme/ErrorLogsTable';
export { tEvents } from './scheme/EventsTable';
export { tEventsDates } from './scheme/EventsDatesTable';
export { tEventsSalesConfiguration } from './scheme/EventsSalesConfigurationTable';
export { tEventsSales } from './scheme/EventsSalesTable';
export { tEventsTeams } from './scheme/EventsTeamsTable';
export { tEventsTicketsConfiguration } from './scheme/EventsTicketsConfigurationTable';
export { tExports } from './scheme/ExportsTable';
export { tExportsLogs } from './scheme/ExportsLogsTable';
export { tFeedback } from './scheme/FeedbackTable';
export { tHotels } from './scheme/HotelsTable';
export { tHotelsBookings } from './scheme/HotelsBookingsTable';
export { tHotelsPayments } from './scheme/HotelsPaymentsTable';
export { tInboxEmail } from './scheme/InboxEmailTable';
export { tInboxEmailAttachments } from './scheme/InboxEmailAttachmentsTable';
export { tInboxThreads } from './scheme/InboxThreadsTable';
export { tIntegrationsLogs } from './scheme/IntegrationsLogsTable';
export { tLogs } from './scheme/LogsTable';
export { tLogsFormat } from './scheme/LogsFormatTable';
export { tNardo } from './scheme/NardoTable';
export { tNardoPersonalised } from './scheme/NardoPersonalisedTable';
export { tOutboxEmail } from './scheme/OutboxEmailTable';
export { tOutboxTwilio } from './scheme/OutboxTwilioTable';
export { tPermissions } from './scheme/PermissionsTable';
export { tPermissionsRoles } from './scheme/PermissionsRolesTable';
export { tRefunds } from './scheme/RefundsTable';
export { tRetention } from './scheme/RetentionTable';
export { tRoles } from './scheme/RolesTable';
export { tScheduleLogs } from './scheme/ScheduleLogsTable';
export { tSchedule } from './scheme/ScheduleTable';
export { tSettings } from './scheme/SettingsTable';
export { tShiftsCategories } from './scheme/ShiftsCategoriesTable';
export { tShifts } from './scheme/ShiftsTable';
export { tStorage } from './scheme/StorageTable';
export { tSubscriptions } from './scheme/SubscriptionsTable';
export { tSubscriptionsPublications } from './scheme/SubscriptionsPublicationsTable';
export { tTasks } from './scheme/TasksTable';
export { tTeamsRoles } from './scheme/TeamsRolesTable';
export { tTeams } from './scheme/TeamsTable';
export { tTeamsVisibility } from './scheme/TeamsVisibilityTable';
export { tTrainings } from './scheme/TrainingsTable';
export { tTrainingsAssignments } from './scheme/TrainingsAssignmentsTable';
export { tTrainingsExtra } from './scheme/TrainingsExtraTable';
export { tTwilioWebhookCalls } from './scheme/TwilioWebhookCallsTable';
export { tUsersAuth } from './scheme/UsersAuthTable';
export { tUsersCommunication } from './scheme/UsersCommunicationTable';
export { tUsersEvents } from './scheme/UsersEventsTable';
export { tUsersEventsFavourites } from './scheme/UsersEventsFavouritesTable';
export { tUsersEventsPreferencesAvailability } from './scheme/UsersEventsPreferencesAvailabilityTable';
export { tUsersEventsPreferencesHotel } from './scheme/UsersEventsPreferencesHotelTable';
export { tUsersEventsPreferencesParticipation } from './scheme/UsersEventsPreferencesParticipationTable';
export { tUsersEventsPreferencesRefunds } from './scheme/UsersEventsPreferencesRefundsTable';
export { tUsersEventsPreferencesTraining } from './scheme/UsersEventsPreferencesTrainingTable';
export { tUsersEventsTickets } from './scheme/UsersEventsTicketsTable';
export { tUsersPasskeys } from './scheme/UsersPasskeysTable';
export { tUsersSessions } from './scheme/UsersSessionsTable';
export { tUsersSettings } from './scheme/UsersSettingsTable';
export { tVendorsSchedule } from './scheme/VendorsScheduleTable';
export { tVendors } from './scheme/VendorsTable';
export { tWebVitals } from './scheme/WebVitalsTable';
export { tWeeztixOrders } from './scheme/WeeztixOrdersTable';
export { tWeeztixPurchases } from './scheme/WeeztixPurchasesTable';
export { tWeeztixTicketTypes } from './scheme/WeeztixTicketTypesTable';
export { tWeeztixTickets } from './scheme/WeeztixTicketsTable';
export { tYourTicketProviderPurchases } from './scheme/YourTicketProviderPurchasesTable';
export { tYourTicketProviderTickets } from './scheme/YourTicketProviderTicketsTable';

export const tUsers = new class extends UsersTable {
    name = this.displayName.valueWhenNull(this.firstName.concat(' ').concat(this.lastName));
};

export { DBConnection, globalConnection as default } from './Connection';
export { getConnectionPool } from './PoolQueryRunner';
export { getQueryCount, getQueryLog, setDatabaseQueryErrorListener }
    from './ErrorReportingQueryRunner';
export { isMockConnection } from './ConnectionMock';
export { kMaxTextColumnByteLength, truncateToByteLength } from './Utilities';
