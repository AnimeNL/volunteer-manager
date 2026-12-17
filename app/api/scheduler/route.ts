// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type NextRequest, NextResponse } from 'next/server';

import { RecordErrorLog, kLogSeverity } from '@lib/ErrorLog';
import { TaskRunner } from '@lib/scheduler/TaskRunner';
import { consumeInvocationToken, globalScheduler } from '@lib/scheduler/SchedulerImpl';

import { kTaskResult } from '@lib/database';

/**
 * API that powers the scheduler. While time keeping is done outside of Next.js, we want the actual
 * tasks to be executed within Next.js' context, hence issuing them as API calls.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
    const authorization = request.headers.get('authorization');
    const token = authorization?.startsWith('Bearer ')
        ? authorization.slice('Bearer '.length)
        : undefined;

    const task = token ? consumeInvocationToken(token) : undefined;
    if (!task)
        return NextResponse.json({ success: false }, { status: 403 });

    try {
        const taskRunner = TaskRunner.getOrCreateForScheduler(globalScheduler);
        const result = await taskRunner.executeTask(task);

        return NextResponse.json({
            success: result === kTaskResult.TaskSuccess,
        });

    } catch (error: any) {
        if (!process.env.VITEST_POOL_ID)
            console.error(`Scheduler API (${request.nextUrl.pathname}) threw an exception:`, error);

        RecordErrorLog({
            error,
            requestUrl: request.nextUrl,
            severity: kLogSeverity.Error,
            user: undefined,
        });

        return NextResponse.json({ success: false }, { status: 500 });
    }
}
