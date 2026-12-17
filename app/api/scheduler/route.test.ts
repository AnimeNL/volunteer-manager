// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { NextRequest } from 'next/server';

import { POST } from './route';
import { TaskRunner } from '@lib/scheduler/TaskRunner';
import { consumeInvocationToken, issueInvocationToken } from '@lib/scheduler/SchedulerImpl';

import { kTaskResult } from '@lib/database';

function createRequest(headers: Record<string, string> = {}): NextRequest {
    return new NextRequest('http://127.0.0.1:3001/api/scheduler', {
        method: 'POST',
        headers,
    });
}

describe('POST /api/scheduler', () => {
    const issuedTokens: string[] = [];

    function issueTrackedToken(task: Parameters<typeof issueInvocationToken>[0]): string {
        const token = issueInvocationToken(task);
        issuedTokens.push(token);
        return token;
    }

    afterEach(() => {
        for (const token of issuedTokens.splice(0))
            consumeInvocationToken(token);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('rejects requests without an Authorization header', async () => {
        const executeSpy = vi.spyOn(TaskRunner.prototype, 'executeTask');
        const response = await POST(createRequest());

        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ success: false });
        expect(executeSpy).not.toHaveBeenCalled();
    });

    it('rejects requests with non-Bearer authorization or unknown tokens', async () => {
        const executeSpy = vi.spyOn(TaskRunner.prototype, 'executeTask');

        const basicResponse = await POST(createRequest({ Authorization: 'Basic dXNlcjpwYXNz' }));
        expect(basicResponse.status).toBe(403);

        const unknownResponse = await POST(createRequest({ Authorization: 'Bearer unknown-token' }));
        expect(unknownResponse.status).toBe(403);

        expect(executeSpy).not.toHaveBeenCalled();
    });

    it('executes the bound task for a valid token and rejects replay', async () => {
        const executeSpy = vi.spyOn(TaskRunner.prototype, 'executeTask')
            .mockResolvedValueOnce(kTaskResult.TaskSuccess)
            .mockResolvedValueOnce(kTaskResult.TaskFailure);

        const staticToken = issueTrackedToken({ taskId: 42 });
        const staticResponse = await POST(createRequest({ Authorization: `Bearer ${staticToken}` }));

        expect(staticResponse.status).toBe(200);
        expect(await staticResponse.json()).toEqual({ success: true });
        expect(executeSpy).toHaveBeenNthCalledWith(1, { taskId: 42 });

        const replayResponse = await POST(createRequest({ Authorization: `Bearer ${staticToken}` }));
        expect(replayResponse.status).toBe(403);
        expect(executeSpy).toHaveBeenCalledTimes(1);

        const ephemeralToken = issueTrackedToken({ taskName: 'PopulateSchedulerTask' });
        const ephemeralResponse = await POST(
            createRequest({ Authorization: `Bearer ${ephemeralToken}` }));

        expect(ephemeralResponse.status).toBe(200);
        expect(await ephemeralResponse.json()).toEqual({ success: false });
        expect(executeSpy).toHaveBeenNthCalledWith(2, { taskName: 'PopulateSchedulerTask' });
    });

    it('rejects expired tokens', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));

        const executeSpy = vi.spyOn(TaskRunner.prototype, 'executeTask');
        const token = issueTrackedToken({ taskId: 99 });

        vi.advanceTimersByTime(31 * 1000);

        const response = await POST(createRequest({ Authorization: `Bearer ${token}` }));
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ success: false });
        expect(executeSpy).not.toHaveBeenCalled();
    });
});
