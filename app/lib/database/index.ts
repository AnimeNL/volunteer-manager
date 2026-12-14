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
export { tScheduleReminders } from './scheme/ScheduleRemindersTable';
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

export type { DBConnection } from './Connection';

export {
    type ActivityType,
    type EventSaleCategory,
    type EventTicketCategory,
    type EventTicketProvider,
    type ShirtFit,
    type ShirtSize,
    type SubscriptionType,
    kActivityType,
    kEventSaleCategory,
    kEventTicketCategory,
    kEventTicketProvider,
    kShirtFit,
    kShirtSize,
    kSubscriptionType,
} from './EnumerationCheck';

export { type Mutation, type MutationSeverity, kMutation, kMutationSeverity }
    from './scheme/ActivitiesLogsTable';
export { type Mutation as ScheduleMutation, kMutation as kScheduleMutation }
    from './scheme/ScheduleLogsTable';
export { type ContentType, kContentType } from './scheme/ContentTable';
export { type DisplayHelpRequestStatus, kDisplayHelpRequestStatus } from './scheme/DisplaysTable';
export {
    type RequestReceivedTarget as DisplayHelpRequestTarget,
    kRequestReceivedTarget as kDisplayHelpRequestTarget,
} from './scheme/DisplaysRequestsTable';
export { type EnvironmentPurpose, kEnvironmentPurpose } from './scheme/EnvironmentsTable';
export {
    type ErrorSource,
    type ErrorUserIdConfidence as LogUserIdConfidence,
    kErrorSource,
    kErrorUserIdConfidence as kLogUserIdConfidence,
} from './scheme/ErrorLogsTable';
export { type DateType, kDateType } from './scheme/EventsDatesTable';
export { type EventAvailabilityStatus, kEventAvailabilityStatus } from './scheme/EventsTable';
export { type ExportType, kExportType } from './scheme/ExportsTable';
export { type FeedbackResponse, kFeedbackResponse } from './scheme/FeedbackTable';
export {
    type PaymentResponsible as HotelPaymentResponsible,
    kPaymentResponsible as kHotelPaymentResponsible,
} from './scheme/HotelsPaymentsTable';
export {
    type LogIntegration as IntegrationLogTarget,
    type LogStatus as IntegrationLogStatus,
    kLogIntegration as kIntegrationLogTarget,
    kLogStatus as kIntegrationLogStatus,
} from './scheme/IntegrationsLogsTable';
export {
    type OutboxType as TwilioOutboxType,
    kOutboxType as kTwilioOutboxType,
} from './scheme/OutboxTwilioTable';
export { type RetentionStatus, kRetentionStatus } from './scheme/RetentionTable';
export {
    type ReminderChannel,
    type TargetType as ReminderTargetType,
    kReminderChannel,
    kTargetType as kReminderTargetType,
} from './scheme/ScheduleRemindersTable';
export { type ShiftDemandOverlap, kShiftDemandOverlap } from './scheme/ShiftsTable';
export { type FileType, kFileType } from './scheme/StorageTable';
export {
    type TaskInvocationResult as TaskResult,
    kTaskInvocationResult as kTaskResult,
} from './scheme/TasksTable';
export {
    type WebhookCallEndpoint as TwilioWebhookEndpoint,
    kWebhookCallEndpoint as kTwilioWebhookEndpoint,
} from './scheme/TwilioWebhookCallsTable';
export { type AuthType, kAuthType } from './scheme/UsersAuthTable';
export { type RegistrationStatus, kRegistrationStatus } from './scheme/UsersEventsTable';
export {
    type Language as CommunicationLanguage,
    kLanguage as kCommunicationLanguage,
} from './scheme/UsersTable';
export {
    type VendorGender,
    type VendorTeam,
    kVendorGender,
    kVendorTeam,
} from './scheme/VendorsTable';
export {
    type VitalDeviceType as WebVitalDeviceType,
    type VitalMetric as WebVitalMetric,
    type VitalNavigationType as WebVitalNavigationType,
    kVitalDeviceType as kWebVitalDeviceType,
    kVitalMetric as kWebVitalMetric,
    kVitalNavigationType as kWebVitalNavigationType,
} from './scheme/WebVitalsTable';
export { type WeeztixTicketType, kWeeztixTicketType } from './scheme/WeeztixTicketTypesTable';

export { globalConnection as default } from './Connection';
