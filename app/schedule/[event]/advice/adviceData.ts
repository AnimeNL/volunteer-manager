// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { after } from 'next/server';
import { cache } from 'react';

import type { CachedEvent } from '@lib/cache';
import type { EventShiftAssignment, EventState } from '@lib/event';
import type { User } from '@lib/auth';
import { Cache } from '@lib/cache';
import { LogBuilder } from '@lib/log';
import { PromptFactory } from '@lib/ai/PromptFactory';
import { createAiClient } from '@lib/integrations/genai';
import { formatDate } from '@lib/Temporal';
import { toEventTime } from '../lib/programTime';
import db, { tNardo, tNardoPersonalised, tUsersEvents } from '@lib/database';

import { kRegistrationStatus } from '@lib/database';

/**
 * Visible Del a Rie Advies entry selected for the current rotation window.
 */
interface NardoAdviceEntry {
    advice: string;
    id: number;
}

/**
 * Result returned by `getPersonalisedAdvice()`.
 */
type PersonalisedAdviceResult =
    | { advice: string; success: true }
    | { error: string; success: false };

/**
 * Internal sentinel thrown inside `Cache.getOrInsert()` when generation fails so failed responses
 * are never stored in `NardoPersonalisedAdvice`.
 */
class AdviceGenerationError extends Error {}

/**
 * Cached query selecting a single visible piece of Del a Rie Advies, deterministically rotated
 * every `timeLimitMinutes` minutes.
 */
const loadNardoAdvice = cache(
    async (seed: number): Promise<NardoAdviceEntry | undefined> => {
        const entry = await Cache.getInstance('NardoAdvice').getOrInsert(seed, async () => {
            return await db.selectFrom(tNardo)
                .where(tNardo.nardoVisible.equals(true))
                .select({
                    advice: tNardo.nardoAdvice,
                    id: tNardo.nardoId,
                })
                .orderBy(db.seededRandom(seed))
                .limit(1)
                .executeSelectNoneOrOne();
        });

        return entry ?? undefined;
    });

/**
 * Computes the deterministic rotation seed for `currentTime` in `timeLimitMinutes`-minute buckets.
 */
function computeAdviceSeed(timeLimitMinutes: number, currentTime: Temporal.ZonedDateTime): number {
    const clampedMinutes = Number.isFinite(timeLimitMinutes) ? Math.max(1, timeLimitMinutes) : 5;
    const timeLimitSeconds = Math.round(clampedMinutes * 60);
    const seedBase = Math.floor(currentTime.epochMilliseconds / 1000);
    return Math.floor(seedBase / timeLimitSeconds) * timeLimitSeconds;
}

/**
 * Returns the active piece of Del a Rie Advies for the current time window, or `undefined` when
 * no visible advice entries exist.
 */
export async function getNardoAdvice(
    timeLimitMinutes: number,
    currentTime: Temporal.ZonedDateTime): Promise<string | undefined>
{
    const entry = await loadNardoAdvice(computeAdviceSeed(timeLimitMinutes, currentTime));
    return entry?.advice;
}

/**
 * Resolves the human-readable location name for `assignment`, defaulting to "Volunteer Lounge".
 */
function resolveAssignmentLocation(
    eventState: EventState, assignment: EventShiftAssignment): string
{
    if (assignment.locationId !== undefined) {
        const location = eventState.program.getLocation(assignment.locationId);
        if (location)
            return location.name;
    }

    return 'Volunteer Lounge';
}

/**
 * Composes the volunteer's current or upcoming shift context for `userId` at `currentTime`.
 */
function buildVolunteerShiftContext(
    eventState: EventState | undefined,
    eventTimeZone: string,
    userId: number,
    currentTime: Temporal.ZonedDateTime): string
{
    const volunteerState = eventState?.at(currentTime).volunteer(userId);
    if (!eventState || !volunteerState) {
        return (
            'They are a volunteer, but have not signed up to participate in any of our teams ' +
            'yet. Maybe remind them that they should?'
        );
    }

    if (volunteerState.activeAssignments.length > 0) {
        const assignment = volunteerState.activeAssignments[0];
        const shift = eventState.shifts.getShift(assignment.shiftId);
        const location = resolveAssignmentLocation(eventState, assignment);
        const end = formatDate(toEventTime(assignment.endMs, eventTimeZone), 'dddd [at] HH:mm');

        return (
            `They are currently on the "${shift?.name ?? 'scheduled'}" shift, taking place in ` +
            `the ${location}. It is due to end on ${end}.`
        );
    }

    if (volunteerState.nextShift) {
        const assignment = volunteerState.nextShift;
        const shift = eventState.shifts.getShift(assignment.shiftId);
        const location = resolveAssignmentLocation(eventState, assignment);
        const start = formatDate(toEventTime(assignment.startMs, eventTimeZone), 'dddd [at] HH:mm');

        return (
            `They are next scheduled on the "${shift?.name ?? 'scheduled'}" shift, taking place ` +
            `in the ${location}. It is due to start on ${start}.`
        );
    }

    const totalAssignments = eventState.shifts.getAssignmentsForVolunteer(userId).length;
    if (!totalAssignments)
        return 'Their shifts are a surprise; none have been scheduled yet.';

    return (
        'They finished all of their shifts, and have helped us out tremendously well. Maybe ' +
        'emphasise that?'
    );
}

/**
 * Generates (or returns a cached) piece of personalised Del a Rie Advies for `user` in `event`.
 */
export async function getPersonalisedAdvice(params: {
    currentTime: Temporal.ZonedDateTime;
    event: CachedEvent;
    eventState?: EventState;
    timeLimitMinutes: number;
    user: User;
}): Promise<PersonalisedAdviceResult> {
    const { currentTime, event, eventState, timeLimitMinutes, user } = params;

    const entry = await loadNardoAdvice(computeAdviceSeed(timeLimitMinutes, currentTime));
    if (!entry)
        return { error: 'No advice is currently available.', success: false };

    const cacheKey = { eventId: event.id, nardoId: entry.id, userId: user.id };
    try {
        const advice = await Cache.getInstance('NardoPersonalisedAdvice').getOrInsert(
            cacheKey,
            () => generatePersonalisedAdvice({ currentTime, entry, event, eventState, user }));

        if (!advice)
            return { error: 'No advice is currently available.', success: false };

        return { advice, success: true };
    } catch (error) {
        if (error instanceof AdviceGenerationError)
            return { error: error.message, success: false };

        throw error;
    }
}

/**
 * Generates and persists a personalised Del a Rie Advies response for `user`.
 */
async function generatePersonalisedAdvice(params: {
    currentTime: Temporal.ZonedDateTime;
    entry: NardoAdviceEntry;
    event: CachedEvent;
    eventState?: EventState;
    user: User;
}): Promise<string> {
    const { currentTime, entry, event, eventState, user } = params;

    const prompt = PromptFactory.createById('nardo-personalised-advice');
    const [ tenure, , client ] = await Promise.all([
        db.selectFrom(tUsersEvents)
            .where(tUsersEvents.userId.equals(user.id)
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
            .selectOneColumn(db.countDistinct(tUsersEvents.eventId))
            .executeSelectOne(),
        prompt.template,
        createAiClient(),
    ]);

    const currentLocalDate = formatDate(
        currentTime.withTimeZone(event.timeZone), 'dddd, MMMM Do, YYYY [at] HH:mm');
    const startDate = formatDate(
        event.startTime.withTimeZone(event.timeZone), 'dddd, MMMM Do, YYYY [at] h:mm A');
    const endDate = formatDate(
        event.endTime.withTimeZone(event.timeZone), 'dddd, MMMM Do, YYYY [at] h:mm A');

    const nardoPersonalisedInput = await prompt.evaluate({
        additionalContext: buildVolunteerShiftContext(
            eventState, event.timeZone, user.id, currentTime),
        advice: entry.advice,
        audience: {
            name: user.firstName,
            tenure,
        },
        date: currentLocalDate,
        event: {
            endDate,
            location: event.location ?? 'The Netherlands',
            name: event.name,
            startDate,
        },
    });

    const response = await client.safeGenerateText({
        complexity: prompt.complexity,
        prompt: nardoPersonalisedInput,
        systemPrompt: prompt.systemPrompt,
    });
    if (!response.success)
        throw new AdviceGenerationError(response.error);

    const nardoPersonalisedOutput = response.text;

    after(async () => {
        const insertId = await db.insertInto(tNardoPersonalised)
            .set({
                nardoPersonalisedDate: db.currentZonedDateTime(),
                nardoPersonalisedInput,
                nardoPersonalisedOutput,
                nardoPersonalisedUserId: user.id,
            })
            .returningLastInsertedId()
            .executeInsert();

        await LogBuilder.for('CreateNardoPersonalisedAdvice')
            .withCondition(!!insertId)
            .withInitiatorUser(user)
            .recordImmediately({
                id: insertId,
            });
    });

    return nardoPersonalisedOutput;
}
