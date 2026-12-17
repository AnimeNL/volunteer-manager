// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Task names registered in `TaskRegistry.ts`. Kept in a leaf module so `ScheduleTask` can type-check
 * task names without importing `TaskRegistry` (which imports all task implementations).
 */
export type RegisteredTasks =
    | 'CancelTicketTask'
    | 'CleanUpExpiredSessionsTask'
    | 'CleanUpIntegrationLogsTask'
    | 'CreateTicketTask'
    | 'DutyBookSummaryTask'
    | 'ImportActivitiesTask'
    | 'NoopComplexTask'
    | 'NoopTask'
    | 'PopulateSchedulerTask'
    | 'SendEmailTask'
    | 'SendScheduleRemindersTask'
    | 'SendSmsTask'
    | 'SendWhatsappTask'
    | 'UpdateTicketTask'
    | 'WeeztixImportTask'
    | 'YourTicketProviderImportTask';
