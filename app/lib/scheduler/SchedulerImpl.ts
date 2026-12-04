// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Scheduler, type TaskIdentifier } from './Scheduler';
import { SchedulerRunner } from './SchedulerRunner';

declare namespace globalThis {
    let animeConScheduler: Scheduler;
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
 * The scheduler password used for this build of the Volunteer Manager API.
 */
const kSchedulerPassword = process.env.APP_SCHEDULER_PASSWORD;

/**
 * Invokes the singular task identified by the given `task`. This is done by issuing a fetch to a
 * Next.js-backed API for consistency with the rest of the Volunteer Manager.
 */
export async function invokeTask(task: TaskIdentifier): Promise<void> {
    const response = await fetch(kSchedulerEndpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            password: kSchedulerPassword,
            ...task,
        }),
        signal: AbortSignal.timeout(kSchedulerInvocationTimeoutMs),
    });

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
