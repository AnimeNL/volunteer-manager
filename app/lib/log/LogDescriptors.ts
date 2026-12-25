// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { LogPayloadAllowedTypes } from './LogTypes';

/**
 * Utility type to indicate that no parameters are required for a particular log type.
 */
type NoParameters = Record<string, never>;

/**
 * Parameters that must be given for each of the log types.
 */
interface LogTypeParameterMap {
    // ---------------------------------------------------------------------------------------------
    // Administration > Dashboard > Communication
    // ---------------------------------------------------------------------------------------------

    PublishSubscriptionTest: NoParameters;

    ReminderOptIn: {
        channel: 'email' | 'sms' | 'whatsapp';
        recipient: string;
    };

    ReminderOptOut: {
        channel: 'email' | 'sms' | 'whatsapp';
        recipient: string;
        suffix: string;
    };

    SendCommunication: {
        communicationId?: number;
        regarding: string;
        taskId: number;
    };

    UpdateAccountSubscriptions: {
        added: string[];
        updated: string[];
        removed: string[];
    };

    // ---------------------------------------------------------------------------------------------
    // Administration > Dashboard > System
    // ---------------------------------------------------------------------------------------------

    CreateEmailAddress: {
        address: string;
    };

    CreateLogMessageFormat: {
        type: string;
    };

    CreatePermissionRole: {
        role: string;
    };

    CreateSchedulerTask: {
        taskName: string;
    };

    DatabaseError: {
        message: string;
        stack?: string;
        query: string;
        params: string[];
    };

    DeleteEmailAddress: {
        address: string;
    };

    DeletePermissionRole: {
        role: string;
    };

    ExecuteSchedulerTask: {
        taskId: number;
        taskName: string;
        result: string;
    };

    RepeatSchedulerTask: {
        taskId: number;
        taskName: string;
        repeatedTaskId: number;
    };

    UpdateAiPrompt: {
        prompt: string;
    };

    UpdateContent: {
        context: string;
        mutation: string;
    };

    UpdateEmailAddress: {
        address: string;
    };

    UpdateIntegrationSettings: {
        integration:
            'AnimeCon' | 'Email' | 'Generative AI' | 'Google' | 'Twilio' | 'Weeztix' |
            'YourTicketProvider';
    };

    UpdateLogMessageFormat: {
        type: string;
    };

    UpdatePermission: {
        permission: string;
    };

    UpdatePermissionRole: {
        role: string;
    };

    UpdateRolePermissions: {
        role: string;
    };

    UpdateSystemSettings: {
        updated: string[];
    };

    // ---------------------------------------------------------------------------------------------
    // Administration > Organisation
    // ---------------------------------------------------------------------------------------------

    AccessExport: {
        event: string;  // short name
        type: string;
    };

    CreateExport: {
        event: string;  // short name
        type: string;
    };

    ExpireExport: {
        event: string;  // short name
        type: string;
    };

    // ---------------------------------------------------------------------------------------------
    // Administration > Organisation > Displays
    // ---------------------------------------------------------------------------------------------

    DeleteDisplay: {
        identifier: string;
        label: string;
    };

    UpdateDisplay: {
        identifier: string;
        label: string;
    };

    UpdateHelpRequest: {
        display: string;
        event: string;  // short name
        mutation: 'Acknowledged' | 'Closed';
    };

    // ---------------------------------------------------------------------------------------------
    // Administration > Organisation > Accounts
    // ---------------------------------------------------------------------------------------------

    AccountActivate: NoParameters;

    AccountIdentifyAccessCode: NoParameters;

    AccountIdentifyPasskey: NoParameters;

    AccountIdentifyPassword: NoParameters;

    AccountIdentityCheck: {
        origin: string;
        userId?: number;
        username: string;
    };

    AccountPasskeyCreate: NoParameters;

    AccountPasskeyDelete: NoParameters;

    AccountPasswordReset: NoParameters;

    AccountPasswordResetRequest: NoParameters;

    AccountPasswordUpdate: NoParameters;

    AccountRegister: NoParameters;

    AccountUpdate: NoParameters;

    AccountUpdateAvatar: NoParameters;

    AdminAnonymizeAccount: NoParameters;

    AdminDeleteAvatar: NoParameters;

    AdminImpersonateVolunteer: NoParameters;

    AdminResetAccessCode: NoParameters;

    AdminResetPasswordLink: NoParameters;

    AdminRevokeSession: {
        device: string;
    };

    AdminSuspendVolunteer: {
        action: 'Restricted' | 'Unrestricted';
    };

    AdminUpdateActivation: {
        action: 'Activated' | 'Deactived';
    };

    AdminUpdateAvatar: NoParameters;

    AdminUpdatePermission: NoParameters;

    AdminUpdateVolunteer: NoParameters;

    AdminVerifyDiscord: NoParameters;

    // ---------------------------------------------------------------------------------------------
    // Administration > Organisation > People & teams
    // ---------------------------------------------------------------------------------------------

    AssignFeedback: {
        assignee?: string;
        id: number;
    };

    RespondToFeedback: {
        action: string;  // Acknowledged | Archived | Declined | Resolved
    };

    SubmitFeedback: {
        id: number;
    };

    // ---------------------------------------------------------------------------------------------
    // Administration > Organisation > Services
    // ---------------------------------------------------------------------------------------------

    CreateNardoAdvice: NoParameters;

    CreateNardoPersonalisedAdvice: {
        id: number;
    };

    DeleteNardoAdvice: NoParameters;

    UpdateNardoAdvice: NoParameters;

    // ---------------------------------------------------------------------------------------------
    // Administration > Organisation > Structure
    // ---------------------------------------------------------------------------------------------

    CreateEnvironment: {
        domain: string;
    };

    CreateRole: {
        role: string;
    };

    CreateTeam: {
        team: string;
    };

    DeleteEnvironment: {
        domain: string;
    };

    ResetTeamKey: {
        team: string;
    };

    UpdateEnvironment: {
        domain: string;
    };

    UpdateRole: {
        role: string;
    };

    UpdateTeam: {
        team: string;
    };

    UpdateTeamEnabled: {
        team: string;
        action: 'Enabled' | 'Disabled';
    };

    // ---------------------------------------------------------------------------------------------
    // Administration > Volunteers
    // ---------------------------------------------------------------------------------------------

    AnonymizeRefundRequests: {
        event: string;  // short name
    };

    AnonymizeVisitorTickets: {
        event: string;  // short name
    };

    AssociateTicketWithVolunteer: {
        event: string;  // short name
    };

    CancelAssociateTicket: {
        event: string;  // short name
        recipient: string;
        purchaseId: number | string;
    };

    CancelVolunteerTicket: {
        event: string;  // short name
        purchaseId: number | string;
    };

    CreateAssociateTicket: {
        event: string;  // short name
        recipient: string;
        purchaseId?: number | string;
    };

    CreateVolunteerTicket: {
        event: string;  // short name
        purchaseId?: number | string;
    };

    CreateEvent: {
        event: string;  // short name
    };

    CreateEventKeyDate: {
        event: string;  // short name
    };

    CreateHotelBooking: {
        event: string;  // short name
        owner: string;
    };

    CreateHotelRoom: {
        event: string;  // short name
        hotelName: string;
        roomName: string;
    };

    CreateKnowledgeBaseCategory: {
        event: string;  // short name
        category: string;
    };

    CreateProgramEntity: {
        event: string;  // short name
        entity: string;
        entityType: 'activity' | 'area' | 'location';
    };

    CreateShiftCategory: {
        category: string;
    };

    CreateTrainingExtraParticipant: {
        event: string;  // short name
        name: string;
    };

    CreateTrainingSession: {
        event: string;  // short name
        date: string;
    };

    DeleteEventKeyDate: {
        event: string;  // short name
        title: string;
    };

    DeleteHotelBooking: {
        event: string;  // short name
        owner: string;
    };

    DeleteHotelRoom: {
        event: string;  // short name
        hotelName: string;
        roomName: string;
    };

    DeleteKnowledgeBaseCategory: {
        event: string;  // short name
        category: string;
    };

    DeleteProgramEntity: {
        event: string;  // short name
        entity: string;
        entityType: 'activity' | 'area' | 'location';
    };

    DeleteShiftCategory: {
        category: string;
    };

    DeleteTrainingExtraParticipant: {
        event: string;  // short name
        name: string;
    };

    DeleteTrainingSession: {
        event: string;  // short name
        date: string;
    };

    DisassociateTicketFromVolunteer: {
        event: string;  // short name
    };

    ResendTicketConfirmation: {
        event: string;  // short name
        purchaseId: string | number;
    };

    ScanTicket: {
        action: 'in' | 'out';
        event: string;  // short name
        purchaseId: number | string;
    };

    UpdateAssociateTicket: {
        event: string;  // short name
        recipient: string;
        purchaseId: number | string;
    };

    UpdateVolunteerTicket: {
        event: string;  // short name
        purchaseId?: number | string;
    };

    UpdateEventImage: {
        event: string;  // short name
    };

    UpdateEventKeyDate: {
        event: string;  // short name
        title: string;
    };

    UpdateEventMap: {
        event: string;  // short name
    };

    UpdateEventProductAssociation: {
        event: string;  // short name
        product: string;
    };

    UpdateEventPublicationStatus: {
        event: string;  // short name
        status: 'Published' | 'Suspended';
    };

    UpdateEventPublishedInformation: {
        event: string;  // short name
        published: 'Published' | 'Unpublished';
        type: 'hotel' | 'refund' | 'training';
    };

    UpdateEventSettings: {
        event: string;  // short name
        type: 'basic' | 'feature' | 'integration' | 'ticketing' | 'Weeztix';
    };

    UpdateEventSlug: {
        event: string;  // short name
        oldSlug: string;
        newSlug: string;
    };

    UpdateEventTeamParticipation: {
        event: string;  // short name
        team: string;  // name
    };

    UpdateHotelBooking: {
        event: string;  // short name
        owner: string;
    };

    UpdateHotelPayment: {
        event: string;  // short name
        occupant: string;
    };

    UpdateHotelRoom: {
        event: string;  // short name
        hotelName: string;
        roomName: string;
    };

    UpdateKnowledgeBase: {
        event: string;  // short name
        question: string;
        mutation: string;
    };

    UpdateKnowledgeBaseCategory: {
        event: string;  // short name
        category: string;
    };

    UpdateProgramEntity: {
        event: string;  // short name
        entity: string;
        entityType: 'activity' | 'area' | 'location';
    };

    UpdateProgramRequest: {
        event: string;  // short name
        activity: string;
    };

    UpdateRefundRequest: {
        event: string;  // short name
    };

    UpdateShiftCategory: {
        category: string;
    };

    UpdateTicketPurchase: {
        event: string;  // short name
        purchaseId: string;
    };

    UpdateTrainingAssignment: {
        event: string;  // short name
        participant: string;
    };

    UpdateTrainingExtraParticipant: {
        event: string;  // short name
        name: string;
    };

    UpdateTrainingSession: {
        event: string;  // short name
        date: string;
    };

    // ---------------------------------------------------------------------------------------------
    // Administration > Volunteers > Team
    // ---------------------------------------------------------------------------------------------

    ClaimApplication: {
        event: string;  // short name
        team: string;  // title ("Volunteering Crew")
    };

    CreateApplication: {
        event: string;  // short name
        team: string;  // title ("Volunteering Crew")
    };

    CreateDutyBookIncident: {
        event: string;  // short name
        incidentId: number;
    };

    CreateShift: {
        event: string;  // short name
        team: string;  // title
        shift: string;  // name
    };

    CreateVendor: {
        event: string;  // short name
        vendor: string;
        name: string;
    };

    DecideApplication: {
        event: string;  // short name
        team: string;  // title ("Volunteering Crew")
        verdict: 'Accepted' | 'Rejected';
    };

    DeleteDutyBookIncident: {
        event: string;  // short name
        incidentId: number;
    };

    DeleteShift: {
        event: string;  // short name
        team: string;  // title
        shift: string;  // name
    };

    DeleteVendor: {
        event: string;  // short name
        vendor: string;
        name: string;
    };

    MoveApplication: {
        team: string;  // short name
    };

    ReconsiderApplication: {
        event: string;  // short name
        team: string;  // title ("Volunteering Crew")
    };

    NotifyScheduleChanges: {
        channel: 'email' | 'sms' | 'whatsapp' | 'whatsapp-manual';
        event: string;  // short name
        team: string;  // title ("Volunteering Crew")
    };

    RecordRetentionOutreach: {
        event: string;  // short name
        channel: 'e-mail' | 'WhatsApp';
    };

    ReleaseApplication: {
        event: string;  // short name
        team: string;  // title ("Volunteering Crew")
    };

    UpdateApplicationOverrides: {
        event: string;  // short name
    };

    UpdateDutyBookIncident: {
        event: string;  // short name
        incidentId: number;
    };

    UpdateDutyBookIncidentVisibility: {
        event: string;  // short name
        incidentId: number;
    };

    UpdateRetention: {
        event: string;  // short name
    };

    UpdateShift: {
        event: string;  // short name
        team: string;  // title
        shift: string;  // name
    };

    UpdateShiftDemand: {
        event: string;  // short name
        team: string;  // title
        shift: string;  // name
    };

    UpdateVendor: {
        event: string;  // short name
        vendor: string;
        name: string;
    };

    UpdateVendorSchedule: {
        event: string;  // short name
        vendor: string;
    };

    UpdateVolunteerNotes: {
        event: string;  // short name
        team: string;  // title
    };

    UpdateVolunteerRole: {
        event: string;  // short name
        role: string;  // name
        team: string;  // title
    };

    UpdateVolunteerStatus: {
        action: 'Cancelled' | 'Reinstated';
        event: string;  // short name
        team: string;  // title
    };

    UpdateVolunteerTeam: {
        event: string;  // short name
        sourceTeam: string;  // name
        targetTeam: string;  // name
    };

    UpdateWebsiteSettings: {
        domain: string;
        eventName: string;
    };

    // ---------------------------------------------------------------------------------------------
    // Registration portal:
    // ---------------------------------------------------------------------------------------------

    SubmitApplication: {
        event: string;  // short name
        team: string;  // title
    };

    UpdateAvailabilityPreferences: {
        event: string;  // short name
        team: string;  // title
    };

    UpdateHotelPreferences: {
        event: string;  // short name
    };

    UpdateParticipationPreferences: {
        event: string;  // short name
    };

    UpdateRefundPreferences: {
        event: string;  // short name
    };

    UpdateTrainingPreferences: {
        event: string;  // short name
    };

    // ---------------------------------------------------------------------------------------------
    // Schedule portal:
    // ---------------------------------------------------------------------------------------------

    ScheduleApproveShiftOffer: {
        event: string;  // short name
        shift: string;  // shift name
        team: string;  // team name
    };

    ScheduleCancelBackup: {
        event: string;  // short name
        shift: string;  // shift name
        team: string;  // team name
    };

    ScheduleCancelShiftOffer: {
        event: string;  // short name
        shift: string;  // shift name
        team: string;  // team name
    };

    ScheduleClaimShift: {
        event: string;  // short name
        shift: string;  // shift name
        team: string;  // team name
    };

    ScheduleDeclineShiftOffer: {
        event: string;  // short name
        shift: string;  // shift name
        team: string;  // team name
    };

    ScheduleOfferShift: {
        event: string;  // short name
        shift: string;  // shift name
        team: string;  // team name
    };

    ScheduleShiftSwapAccepted: {
        event: string;  // short name
        requesterShift: string;
        targetShift: string;
        team: string;  // team name
    };

    ScheduleShiftSwapCancelled: {
        event: string;  // short name
        requesterShift: string;
        targetShift: string;
        team: string;  // team name
    };

    ScheduleShiftSwapDeclined: {
        event: string;  // short name
        requesterShift: string;
        targetShift: string;
        team: string;  // team name
    };

    ScheduleShiftSwapRequested: {
        event: string;  // short name
        requesterShift: string;
        targetShift: string;
        team: string;  // team name
    };

    // ---------------------------------------------------------------------------------------------
    // Log types that should only be used for internal purposes:
    // ---------------------------------------------------------------------------------------------

    TestWithParameters: {
        firstName: string;
        age: number;
    };

    TestWithoutParameters: NoParameters;

    // ---------------------------------------------------------------------------------------------
    // Deprecated descriptors that should no longer be used:
    // ---------------------------------------------------------------------------------------------

    // TODO: None yet
}

/**
 * Set of unique names of log messages that can be recorded.
 */
export type LogType = keyof LogTypeParameterMap;

/**
 * Acquire the parameters that are required for a log message of type `T`.
 */
export type LogTypeParameters<T extends LogType> = LogTypeParameterMap[T];

// -------------------------------------------------------------------------------------------------

/**
 * Utility type that substitutes and invalid log type parameter types with `never`.
 */
type ValidateLogTypeParameterMap<T> = {
    [K in keyof T]: T[K] extends Record<string, any>
        ? { [P in keyof T[K]]: T[K][P] extends LogPayloadAllowedTypes | undefined ? T[K][P] : never }
        : T[K];
};

/**
 * Utility type that asserts whether the `LogTypeParameterMap` does not contain any `never` types.
 */
type AssertValidLogTypeParameterMap =
    LogTypeParameterMap extends ValidateLogTypeParameterMap<LogTypeParameterMap> ? true : never;

/**
 * Actual assertion that the `LogTypeParameterMap` only contains valid payload types.
 *
 * If a compile error is generated by this line, then the `LogTypeParameterMap` contains one or more
 * log types that contain a payload not conformant to the `LogPayloadAllowedTypes` type -- most
 * likely something that was just added.
 *
 * Log message payloads only allow plain key-value data types as the metadata is intended for
 * display in a user interface. Additional types can be added, but then the UI needs to be updated.
 */
const __assertValidLogTypeParameterMap: AssertValidLogTypeParameterMap = true;
