// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import type { CommunicationPromptId } from './PromptFactory';
import type { Language } from './Language';
import { PromptExecutor, type GetPromptParameters } from './PromptExecutor';
import { PromptFactory } from './PromptFactory';
import { createTicketService } from '@lib/tickets';
import { executeServerAction } from '@lib/serverAction';
import { getEvent } from '@lib/cache';
import { markdownToJsx } from '@components/Markdown';
import { queryActivityContext } from './prompts/context/ActivityContextParameters';
import { queryAuthorContext } from './prompts/context/AuthorContextParameters';
import { queryEventContext } from './prompts/context/EventContextParameters';
import { queryFeedbackContext } from './prompts/context/FeedbackContextParameters';
import { queryHotelBookingContext } from './prompts/context/HotelBookingContextParameters';
import { queryActivityRecipientContext, queryRecipientContext, queryRecipientOtherTeams } from './prompts/context/RecipientContextParameters';
import { queryTeamContext } from './prompts/context/TeamContextParameters';
import { queryTeamInviteKeyContext } from './prompts/context/TeamInviteKeyContextParameters';
import { queryTrainingContext } from './prompts/context/TrainingContextParameters';
import { readSetting } from '@lib/Settings';
import { requireAuthentication } from '@lib/auth';
import db from '@lib/database';

import type * as prompts from './prompts';

import { kAnyTeam } from '@lib/auth/access';

/**
 * Zod types that describe the information required to execute a communication prompt.
 *
 * Note that `author` is omitted from all types and will be dynamically added based on the user who
 * is executing this prompt. This is intentional to mitigate the ability for people to impersonate
 * others when generating e-mails. It's also intentionally not fool proof, as the generated message
 * merely is a suggestion after all.
 */
const kCommunicationPromptData = {
    'application-approved': z.object({ eventId: z.number(), teamId: z.number() }),
    'application-rejected': z.object({ eventId: z.number(), teamId: z.number() }),
    'event-dates-announced': z.object({ eventId: z.number(), teamId: z.number() }),
    'event-hotels-announced': z.object({ eventId: z.number(), teamId: z.number() }),
    'event-trainings-announced': z.object({ eventId: z.number(), teamId: z.number() }),
    'feedback-response': z.object({ feedbackId: z.number() }),
    'hotel-confirmation': z.object({
        bookingId: z.number(),
        eventId: z.number(),
        teamId: z.number(),
    }),
    'hotel-payment-reminder': z.object({
        bookingId: z.number(),
        eventId: z.number(),
        teamId: z.number(),
    }),
    'participation-cancelled': z.object({ eventId: z.number(), teamId: z.number() }),
    'participation-reinstated': z.object({ eventId: z.number(), teamId: z.number() }),
    'participation-reminder': z.object({ eventId: z.number(), teamId: z.number() }),
    'program-activity-check-in': z.object({
        activityId: z.number(),
        eventId: z.number(),
    }),
    'team-change': z.object({
        eventId: z.number(),
        oldTeamId: z.number(),
        newTeamId: z.number(),
    }),
    'training-confirmation': z.object({
        eventId: z.number(),
        teamId: z.number(),
        trainingId: z.number(),
    }),
    'training-reminder': z.object({
        eventId: z.number(),
        teamId: z.number(),
        trainingId: z.number(),
    }),

} as const satisfies { [K in CommunicationPromptId]: z.ZodObject };

/**
 * Helper type to strongly type a given `inputData` based on a known, verified prompt ID.
 */
export type TypedPromptData<K extends keyof typeof kCommunicationPromptData> =
    z.infer<typeof kCommunicationPromptData[K]>;

/**
 * Executes the communication prompt with the given `id`. All metadata expected by the prompt must
 * be given in the `params` through IDs, as it will be fetched from the database depending on the
 * signature expected by the prompt.
 *
 * This action may end up executing five+ queries on the database. This is expensive, but also
 * intentional because it substantially simplifies the code, which we choose to optimise for as this
 * operation will execute O(1000) times per year at most. The lion share of time spent will be in
 * the AI model execution that will happen immediately after in either case.
 *
 * @param id Unique ID of the communication prompt that should be executed.
 * @param recipientId Unique ID of the user to whom the message should be addressed.
 * @param language Language in which the response should be written.
 * @param params Free form (but validated) data required in order to execute the prompt.
 */
export async function executeCommunicationPrompt(
    id: CommunicationPromptId, recipientId: number | undefined, language: Language, params: unknown)
{
    'use server';

    if (!(id in kCommunicationPromptData))
        notFound();

    return executeServerAction(params, kCommunicationPromptData[id], async (inputData, props) => {
        if ('eventId' in inputData) {
            const event = await getEvent(inputData.eventId);
            if (!event)
                notFound();

            // Deliberately checks `event.visible` with `kAnyTeam` rather than per-team or domain
            // permissions: drafting communication prompts is gated behind vetted `/admin` access
            // and cross-team prompt execution is intentional behaviour, not a security boundary.
            await requireAuthentication(props.authenticationContext, {
                permission: 'event.visible',
                scope: {
                    event: event.slug,
                    team: kAnyTeam,
                },
            });
        } else if (id === 'feedback-response') {
            await requireAuthentication(props.authenticationContext, 'organisation.feedback');
        } else {
            notFound();
        }

        const author = await queryAuthorContext(db, props.user.id);

        let recipient: Awaited<ReturnType<typeof queryRecipientContext>>;
        switch (id) {
            case 'program-activity-check-in': {
                const data = inputData as TypedPromptData<'program-activity-check-in'>;
                recipient = await queryActivityRecipientContext(db, data.activityId);
                break;
            }

            default:
                if (!recipientId)
                    notFound();

                recipient = await queryRecipientContext(db, recipientId);
                break;
        }

        const prompt = PromptFactory.createById(id);
        const executor = PromptExecutor.forPrompt(prompt);

        let parameters: Parameters<typeof executor['execute']>[0] | undefined;

        switch (id) {
            case 'application-approved':
            case 'application-rejected':
            case 'event-dates-announced':
            case 'event-hotels-announced':  // TODO: Add hotel information as context
            case 'event-trainings-announced':  // TODO: Add training information as context
            case 'participation-cancelled':
            case 'participation-reinstated': {
                const data = inputData as TypedPromptData<'participation-cancelled'>;
                const ticketService = await createTicketService(data.eventId);
                const ticketInfo = ticketService
                    ? (await ticketService.listVolunteerTickets(data.eventId, [ recipientId! ]))
                        .get(recipientId!)
                    : undefined;

                parameters = {
                    author,
                    event: await queryEventContext(db, data.eventId),
                    recipient: {
                        ...recipient,
                        hasTicket: !!ticketInfo && !ticketInfo.cancelled,
                        otherTeams: await queryRecipientOtherTeams(
                            db, recipientId!, data.eventId, data.teamId),
                    },
                    team: await queryTeamContext(db, data.eventId, data.teamId),
                } satisfies GetPromptParameters<prompts.ParticipationCancelledPrompt>;

                break;
            }

            case 'feedback-response': {
                const data = inputData as TypedPromptData<'feedback-response'>;
                parameters = {
                    author,
                    feedback: await queryFeedbackContext(db, data.feedbackId),
                    recipient,
                } satisfies GetPromptParameters<prompts.FeedbackResponsePrompt>;

                break;
            }

            case 'hotel-confirmation':
            case 'hotel-payment-reminder': {
                const data = inputData as TypedPromptData<'hotel-confirmation'>;
                parameters = {
                    author,
                    event: await queryEventContext(db, data.eventId),
                    hotel: await queryHotelBookingContext(db, data.bookingId, recipientId!),
                    recipient,
                    team: await queryTeamContext(db, data.eventId, data.teamId),
                } satisfies GetPromptParameters<prompts.HotelConfirmationPrompt>;

                break;
            }

            case 'participation-reminder': {
                const data = inputData as TypedPromptData<'participation-reminder'>;
                parameters = {
                    author,
                    event: await queryEventContext(db, data.eventId),
                    recipient,
                    team: await queryTeamContext(db, data.eventId, data.teamId),

                    // TODO: Merge `teamInviteKey` back into `team`
                    teamInviteKey:
                        await queryTeamInviteKeyContext(db, data.eventId, data.teamId),
                } satisfies GetPromptParameters<prompts.ParticipationReminderPrompt>;

                break;
            }

            case 'program-activity-check-in': {
                const data = inputData as TypedPromptData<'program-activity-check-in'>;
                parameters = {
                    activity: await queryActivityContext(db, data.activityId),
                    author,
                    event: await queryEventContext(db, data.eventId),
                    recipient,
                } satisfies GetPromptParameters<prompts.ProgramActivityCheckInPrompt>;

                break;
            }

            case 'team-change': {
                const data = inputData as TypedPromptData<'team-change'>;
                parameters = {
                    author,
                    event: await queryEventContext(db, data.eventId),
                    recipient,
                    oldTeam: await queryTeamContext(db, data.eventId, data.oldTeamId),
                    newTeam: await queryTeamContext(db, data.eventId, data.newTeamId),
                } satisfies GetPromptParameters<prompts.TeamChangePrompt>;

                break;
            }

            case 'training-confirmation':
            case 'training-reminder': {
                const data = inputData as TypedPromptData<'training-confirmation'>;
                parameters = {
                    author,
                    event: await queryEventContext(db, data.eventId),
                    recipient,
                    team: await queryTeamContext(db, data.eventId, data.teamId),
                    training: await queryTrainingContext(db, data.trainingId),
                } satisfies GetPromptParameters<prompts.TrainingConfirmationPrompt>;

                break;
            }
        }

        if (!parameters)
            notFound();

        await executor.addSystemPrompt(props.user.id, { language });

        const response = await executor.execute(parameters);
        if (!response.success)
            return response;

        return {
            success: true,

            subject: prompt.getSubject(parameters as any, language),
            message: response.text,
        };
    });
}

/**
 * Zod type that describes information required in order to execute a prompt with the example
 * parameters. The "language" and "personalisation" objects are only required for communication-
 * related prompts, and are otherwise optional.
 */
const kCommunicationExamplePromptData = z.object({
    id: z.string().nonempty(),

    language: z.string().optional(),
    personalisation: z.boolean().optional(),  // TODO: Take a User ID
});

/**
 * Server action to execute a prompt with the configured example parameters. The ID of the prompt
 * must be known, availability of other data depends on the type of prompt.
 */
export async function executePromptWithExampleParameters(formData: unknown) {
    'use server';

    return executeServerAction(formData, kCommunicationExamplePromptData, async (data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.internals.ai');

        const promptInstance = PromptFactory.createById(data.id);
        if (!promptInstance)
            notFound();

        const executor = PromptExecutor.forPrompt(promptInstance);

        switch (promptInstance.metadata.type) {
            case 'Communication': {
                let personalityPrompt: string | undefined;
                if (!data.personalisation)
                    personalityPrompt = await readSetting('ai-communication-personality-prompt');

                await executor.addSystemPrompt(props.user.id, {
                    language: data.language,
                    ...(!!personalityPrompt ? { personalityPrompt } : { /* nothing */ }),
                });

                break;
            }

            case 'Feature':
            case 'Internal':
                break;
        }

        const response = await executor.execute(promptInstance.exampleParameters);
        if (!response.success)
            return response;

        return {
            success: true,
            markdown: markdownToJsx(response.text),
        };
    });
}
