// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { DBConnection } from '@lib/database';
import { TemporalTypeAdapter } from '@lib/database/TemporalTypeAdapter';
import db, { tTasks } from '@lib/database';

/**
 * Options that must be given when inserting a new task into the database.
 */
export interface InsertTaskRequest<ParamsType = unknown, TaskName extends string = string> {
    /**
     * Name of the task that should be registered.
     */
    taskName: TaskName;

    /**
     * Parameters that should be passed to the task, if any.
     */
    params: ParamsType;

    /**
     * When known, the Id of the original task that was ran with this given configuration.
     */
    parentTaskId?: number;

    /**
     * Time after which the task should be executed, in milliseconds.
     */
    delayMs: number;

    /**
     * Optional interval at which the task should repeat itself, in milliseconds.
     */
    intervalMs?: number;
}

/**
 * Inserts a new task into the database and returns its generated `taskId`.
 */
export async function insertTask<ParamsType = unknown>(
    task: InsertTaskRequest<ParamsType>, connection: DBConnection = db): Promise<number>
{
    const delayMsConstant = connection.const(task.delayMs * 1000, 'int');
    const taskScheduledDate =
        connection.fragmentWithType<Temporal.ZonedDateTime>(
            'customLocalDateTime', 'ZonedDateTime', 'required', TemporalTypeAdapter).sql`
                CURRENT_TIMESTAMP() + INTERVAL ${delayMsConstant} MICROSECOND`;

    return await connection.insertInto(tTasks)
        .set({
            taskName: task.taskName,
            taskParams: JSON.stringify(task.params),
            taskParentTaskId: task.parentTaskId,
            taskScheduledIntervalMs: task.intervalMs,
            taskScheduledDate,
        })
        .returningLastInsertedId()
        .executeInsert();
}
