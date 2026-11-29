// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { CachedEvent } from '@lib/cache';
import type { EventShiftAssignment, EventState } from '@lib/event';
import type { User } from '@lib/auth';
import { Cache } from '@lib/cache';
import { LogBuilder } from '@lib/log';
import { PromptExecutor } from '@lib/ai/PromptExecutor';
import { PromptFactory } from '@lib/ai/PromptFactory';
import { formatDate } from '@lib/Temporal';
import { getEventState } from '@lib/event';
import { toEventTime } from '../programTime';
import db, { tNardo, tNardoPersonalised, tUsers, tUsersEvents } from '@lib/database';

import { kRegistrationStatus } from '@lib/database/Types';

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
export type PersonalisedAdviceResult =
    | { advice: string; success: true }
    | { error: string; success: false };

/**
 * Request-cached query selecting a single visible piece of Del a Rie Advies, deterministically
 * rotated every `timeLimitMinutes` minutes.
 */
const loadNardoAdvice = cache(
    async (seed: number): Promise<NardoAdviceEntry | undefined> => {
        return await db.selectFrom(tNardo)
            .where(tNardo.nardoVisible.equals(/* true= */ 1))
            .select({
                advice: tNardo.nardoAdvice,
                id: tNardo.nardoId,
            })
            .orderBy(db.rawFragment`rand(${db.const(seed, 'int')})`)
            .limit(1)
            .executeSelectNoneOrOne() ?? undefined;
    });

/**
 * Computes the deterministic rotation seed for `currentTime` in `timeLimitMinutes`-minute buckets.
 */
function computeAdviceSeed(timeLimitMinutes: number, currentTime: Temporal.ZonedDateTime): number {
    const timeLimitSeconds = Math.max(1, timeLimitMinutes) * 60;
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
    timeLimitMinutes: number;
    user: User;
}): Promise<PersonalisedAdviceResult> {
    const { currentTime, event, timeLimitMinutes, user } = params;

    const entry = await loadNardoAdvice(computeAdviceSeed(timeLimitMinutes, currentTime));
    if (!entry)
        return { error: 'No advice is currently available.', success: false };

    const adviceCache = Cache.getInstance('NardoPersonalisedAdvice');
    const cacheKey = { eventId: event.id, nardoId: entry.id, userId: user.id };
    const cached = adviceCache.get(cacheKey);
    if (cached)
        return { advice: cached, success: true };

    const usersEventsJoin = tUsersEvents.forUseInLeftJoin();
    const [ eventState, userContext ] = await Promise.all([
        getEventState(event),
        db.selectFrom(tUsers)
            .leftJoin(usersEventsJoin)
                .on(usersEventsJoin.userId.equals(tUsers.userId))
                    .and(usersEventsJoin.registrationStatus.equals(kRegistrationStatus.Accepted))
            .where(tUsers.userId.equals(user.id))
            .select({
                events: db.countDistinct(usersEventsJoin.eventId),
                name: tUsers.firstName,
            })
            .groupBy(tUsers.userId)
            .executeSelectNoneOrOne(),
    ]);

    if (!userContext)
        return { error: 'Could not resolve your volunteer profile.', success: false };

    const currentLocalDate = formatDate(
        currentTime.withTimeZone(event.timeZone), 'dddd, MMMM Do, YYYY [at] HH:mm');
    const startDate = formatDate(
        event.startTime.withTimeZone(event.timeZone), 'dddd, MMMM Do, YYYY [at] h:mm A');
    const endDate = formatDate(
        event.endTime.withTimeZone(event.timeZone), 'dddd, MMMM Do, YYYY [at] h:mm A');

    const prompt = PromptFactory.createById('nardo-personalised-advice');
    const executor = PromptExecutor.forPrompt(prompt);

    const parameters: Parameters<typeof executor.execute>[0] = {
        additionalContext: buildVolunteerShiftContext(
            eventState, event.timeZone, user.id, currentTime),
        advice: entry.advice,
        audience: {
            name: userContext.name,
            tenure: userContext.events,
        },
        date: currentLocalDate,
        event: {
            endDate,
            location: event.location ?? 'The Netherlands',
            name: event.name,
            startDate,
        },
    };

    const nardoPersonalisedInput = await prompt.evaluate(parameters);
    const response = await executor.execute(parameters);
    if (!response.success)
        return { error: response.error, success: false };

    const nardoPersonalisedOutput = response.text;

    const insertId = await db.insertInto(tNardoPersonalised)
        .set({
            nardoPersonalisedDate: db.currentZonedDateTime(),
            nardoPersonalisedInput,
            nardoPersonalisedOutput,
            nardoPersonalisedUserId: user.id,
        })
        .returningLastInsertedId()
        .executeInsert();

    LogBuilder.for('CreateNardoPersonalisedAdvice')
        .withCondition(!!insertId)
        .withInitiatorUser(user)
        .record({
            id: insertId,
        });

    adviceCache.set(cacheKey, nardoPersonalisedOutput);

    return { advice: nardoPersonalisedOutput, success: true };
}
