// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import { IncidentSummaryPrompt } from '@lib/ai/prompts';
import { Publish } from '@lib/subscriptions';
import { TaskWithParams } from '../Task';
import { createAiClient } from '@lib/integrations/genai';
import { invalidateCache } from '@lib/cache';
import { runWithUserContext } from '@lib/integrations/Instrumentation';
import { scheduleTask } from '@lib/scheduler';
import db, { tDutyBook, tUsers } from '@lib/database';

import { kSubscriptionType } from '@lib/subscriptions';

/**
 * Parameter scheme applying to the `DutyBookSummaryTask`.
 */
const kDutyBookSummaryTaskParamScheme = z.object({
    /**
     * Unique ID of the Duty Book entry for which a summary should be generated.
     */
    id: z.number(),

    /**
     * Whether the Duty Book entry should be published after generation succeeds.
     * @default true
     */
    publish: z.boolean().optional(),
});

/**
 * Type definition of the parameter scheme, to be used by TypeScript.
 */
type TaskParams = z.infer<typeof kDutyBookSummaryTaskParamScheme>;

/**
 * Builds a fallback incident summary from the first six words of `incidentText` when AI summary
 * generation fails, ensuring notifications can still be dispatched.
 */
export function buildFallbackIncidentSummary(incidentText: string): string {
    const words = incidentText.trim().split(/\s+/).filter(Boolean);
    if (words.length <= 6)
        return words.join(' ');

    return `${words.slice(0, 6).join(' ')}…`;
}

/**
 * A task that generates an AI summary of a Duty Book entry. Where full entries might be sensitive
 * and thus have to be hidden from volunteers, summaries can be moderated and scraped, either by AI
 * or by a human, so that a high level idea is always available.
 */
export class DutyBookSummaryTask extends TaskWithParams<TaskParams> {
    /**
     * Helper function to schedule generating an AI summary for a Duty Book task. The entry will
     * be published by default, but that can be toggled through the parameters.
     */
    static async Schedule(request: TaskParams, delayMs?: number): Promise<number> {
        return scheduleTask<TaskParams>({
            taskName: 'DutyBookSummaryTask',
            params: {
                id: request.id,
                publish: request.publish ?? true,
            },
            delayMs: delayMs ?? 0,
        });
    }

    override validate(params: unknown): TaskParams | never {
        return kDutyBookSummaryTaskParamScheme.parse(params);
    }

    override async execute(params: TaskParams): Promise<boolean> {
        const incident = await db.selectFrom(tDutyBook)
            .innerJoin(tUsers)
                .on(tUsers.userId.equals(tDutyBook.dutyBookUserId))
            .where(tDutyBook.dutyBookId.equals(params.id))
                .and(tDutyBook.dutyBookDeleted.isNull())
            .select({
                eventId: tDutyBook.dutyBookEventId,
                summary: tDutyBook.dutyBookAiSummary,
                teamId: tDutyBook.dutyBookTeamId,
                text: tDutyBook.dutyBookIncident,
                user: {
                    id: tUsers.userId,
                    name: tUsers.name,
                },
            })
            .executeSelectNoneOrOne();

        if (!incident) {
            this.log.error('The Duty Book incident could not be found.');
            return false;
        }

        if (!!incident.summary) {
            this.log.warning('The Duty Book incident already has a summary. Skipping.');
            return true;
        }

        this.log.info('A summary is necessary for this Duty Book entry, generating...');

        const promptInstance = new IncidentSummaryPrompt();
        const prompt = await promptInstance.evaluate({
            incident: incident.text,
        });

        const summary = await runWithUserContext(incident.user.id, async () => {
            const client = await createAiClient();
            return client.safeGenerateText({
                complexity: 'low',
                prompt,
            });
        });

        let summaryText: string;
        if (summary.success) {
            await db.update(tDutyBook)
                .set({
                    dutyBookAiSummary: summary.text,
                })
                .where(tDutyBook.dutyBookId.equals(params.id))
                .executeUpdate();

            invalidateCache('event.duty-book', { eventId: incident.eventId });

            summaryText = summary.text;

            this.log.info('A summary has been generated. Thank you Gemini.');
            this.log.debug('Summary: ' + summary.text);
        } else {
            summaryText = buildFallbackIncidentSummary(incident.text);
            this.log.warning(
                'Unable to generate a summary using Gemini (' + summary.error +
                '); falling back to a 6-word excerpt.');
        }

        if (params.publish) {
            this.log.info('Scheduling a publication to announce the Duty Book incident...');
            await Publish({
                type: kSubscriptionType.Incident,
                typeId: incident.teamId,
                sourceUserId: incident.user.id,
                message: {
                    author: incident.user.name,
                    summary: summaryText.replace(/\.+$/, ''),  // remove trailing period(s)
                    requestId: params.id,
                },
            });
            this.log.info('Publication has been scheduled.');
        } else {
            this.log.info('Publishing has not been requested. Skipping.');
        }

        return true;
    }
}
