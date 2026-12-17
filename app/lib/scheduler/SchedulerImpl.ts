// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import crypto from 'node:crypto';

import { Scheduler, type TaskIdentifier } from './Scheduler';
import { SchedulerRunner } from './SchedulerRunner';

interface PendingInvocation {
    task: TaskIdentifier;
    expiresAt: number;
}

declare namespace globalThis {
    let animeConScheduler: Scheduler;
    let animeConSchedulerTokens: Map<string, PendingInvocation> | undefined;
}

/**
 * Endpoint at which the scheduler frontend can be reached.
 */
const kSchedulerEndpoint =
    `http://${process.env.HOSTNAME || '127.0.0.1'}:${process.env.PORT || '3001'}/api/scheduler`;

/**
 * Maximum duration, in milliseconds, to wait for a single `/api/scheduler` invocation before
 * aborting as a last-resort circuit breaker against wedged tasks.
 */
const kSchedulerInvocationTimeoutMs = /* 5 minutes= */ 5 * 60 * 1000;

/**
 * Maximum lifetime, in milliseconds, of a single-use scheduler invocation token.
 */
const kSchedulerTokenTtlMs = /* 30 seconds= */ 30 * 1000;

/**
 * In-memory map of pending single-use capability tokens shared via `globalThis` so that both
 * `SchedulerImpl` and `/api/scheduler` see the same tokens across hot module reloads.
 */
if (!globalThis.animeConSchedulerTokens)
    globalThis.animeConSchedulerTokens = new Map();

const pendingInvocations = globalThis.animeConSchedulerTokens;

/**
 * Issues a single-use, short-lived capability token bound to the given `task`.
 */
export function issueInvocationToken(task: TaskIdentifier): string {
    const now = Date.now();
    for (const [ existingToken, entry ] of pendingInvocations) {
        if (entry.expiresAt <= now)
            pendingInvocations.delete(existingToken);
    }

    const token = crypto.randomBytes(32).toString('base64url');
    pendingInvocations.set(token, {
        task,
        expiresAt: now + kSchedulerTokenTtlMs,
    });

    return token;
}

/**
 * Consumes a single-use capability `token` and returns its bound `TaskIdentifier`, or `undefined`
 * if the token is missing, already consumed, or expired.
 */
export function consumeInvocationToken(token: string): TaskIdentifier | undefined {
    const entry = pendingInvocations.get(token);
    if (!entry)
        return undefined;

    pendingInvocations.delete(token);
    if (Date.now() > entry.expiresAt)
        return undefined;

    return entry.task;
}

/**
 * Invokes the singular task identified by the given `task`. This is done by issuing a fetch to a
 * Next.js-backed API for consistency with the rest of the Volunteer Manager.
 */
export async function invokeTask(task: TaskIdentifier): Promise<void> {
    const token = issueInvocationToken(task);
    let response: Response;
    try {
        response = await fetch(kSchedulerEndpoint, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
            },
            signal: AbortSignal.timeout(kSchedulerInvocationTimeoutMs),
        });
    } finally {
        pendingInvocations.delete(token);
    }

    if (!response.ok) {
        throw new Error(
            `Scheduler API responded with HTTP ${response.status} for ${JSON.stringify(task)}`);
    }

    // Ephemeral named tasks (such as PopulateSchedulerTask) have no database row, so exceptions
    // thrown during execution are reported as HTTP 200 with `{ success: false }`. Static tasks
    // (`taskId`) are already finalized in the database on failure and must not be retried here.
    if ('taskName' in task) {
        const result = await response.json();
        if (!result?.success)
            throw new Error(`Scheduler API reported failure for task "${task.taskName}"`);
    }
}

/**
 * Store the scheduler instance on the `globalThis` global, to avoid creating new instances each
 * time this file is reloaded. This provides consistent behaviour in development environments,
 * although the server will have to be restarted when the SchedulerImpl behaviour changes.
 */
if (!globalThis.animeConScheduler) {
    globalThis.animeConScheduler = new Scheduler(invokeTask);

    // Automatically attach the global scheduler to the scheduler runner, so that it will be
    // invoked at a configured cadence to execute any pending tasks.
    SchedulerRunner.getInstance().attachScheduler(globalThis.animeConScheduler);
}

/**
 * The global scheduler used by the Volunteer Manager.
 */
export const globalScheduler = globalThis.animeConScheduler;
