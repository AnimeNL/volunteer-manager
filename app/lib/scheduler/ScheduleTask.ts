// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { DBConnection } from '@lib/database';
import type { InsertTaskRequest } from './InsertTask';
import type { RegisteredTasks } from './RegisteredTasks';
import type { Scheduler } from './Scheduler';
import { globalScheduler } from './SchedulerImpl';
import { insertTask } from './InsertTask';
import db from '@lib/database';

export { insertTask };

/**
 * Options that must be given when scheduling a new task.
 */
export type TaskRequest<ParamsType = unknown> = InsertTaskRequest<ParamsType, RegisteredTasks>;

/**
 * Utility function to schedule the given `task` using the scheduler. The task will be written to
 * the database and will enjoy full debugging information in the administration area.
 */
export async function scheduleTask<ParamsType = unknown>(
    task: TaskRequest<ParamsType>, scheduler?: Scheduler, connection: DBConnection = db)
    : Promise<number>
{
    const taskId = await insertTask(task, connection);

    const actualScheduler = scheduler ?? globalScheduler;
    actualScheduler.queueTask({ taskId }, task.delayMs);

    return taskId;
}
