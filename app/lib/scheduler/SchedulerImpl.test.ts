// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { consumeInvocationToken, invokeTask } from './SchedulerImpl';

describe('SchedulerImpl (invokeTask)', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('throws when the scheduler API responds with a non-OK HTTP status', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(JSON.stringify({ success: false }), { status: 500 }));

        await expect(invokeTask({ taskId: 42 })).rejects.toThrow('HTTP 500');
        await expect(invokeTask({ taskName: 'PopulateSchedulerTask' })).rejects.toThrow('HTTP 500');
    });

    it('throws when an ephemeral taskName returns HTTP 200 with success=false', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(JSON.stringify({ success: false }), { status: 200 }));

        await expect(invokeTask({ taskName: 'PopulateSchedulerTask' }))
            .rejects.toThrow('PopulateSchedulerTask');
    });

    it('does not throw when a static taskId returns HTTP 200 with success=false', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(JSON.stringify({ success: false }), { status: 200 }));

        await expect(invokeTask({ taskId: 42 })).resolves.toBeUndefined();
    });

    it('resolves when the scheduler API responds with HTTP 200 and success=true', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
            new Response(JSON.stringify({ success: true }), { status: 200 }));

        await expect(invokeTask({ taskId: 42 })).resolves.toBeUndefined();
        await expect(invokeTask({ taskName: 'PopulateSchedulerTask' })).resolves.toBeUndefined();
    });

    it('attaches an AbortSignal timeout to the scheduler API request', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(JSON.stringify({ success: true }), { status: 200 }));

        await invokeTask({ taskId: 42 });

        expect(fetchSpy).toHaveBeenCalledWith(
            expect.stringContaining('/api/scheduler'),
            expect.objectContaining({
                signal: expect.any(AbortSignal),
            }));
    });

    it('attaches a single-use Authorization Bearer token bound to the task', async () => {
        let capturedToken: string | undefined;
        vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (_url, init) => {
            const headers = new Headers(init?.headers);
            const auth = headers.get('authorization');
            capturedToken = auth?.startsWith('Bearer ') ? auth.slice('Bearer '.length) : undefined;
            expect(capturedToken).toBeTruthy();
            expect(consumeInvocationToken(capturedToken!)).toEqual({ taskId: 42 });

            return new Response(JSON.stringify({ success: true }), { status: 200 });
        });

        await invokeTask({ taskId: 42 });
        expect(capturedToken).toBeTruthy();
        expect(consumeInvocationToken(capturedToken!)).toBeUndefined();
    });

    it('revokes the issued token when fetch rejects', async () => {
        let capturedToken: string | undefined;
        vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (_url, init) => {
            const headers = new Headers(init?.headers);
            const auth = headers.get('authorization');
            capturedToken = auth?.startsWith('Bearer ') ? auth.slice('Bearer '.length) : undefined;
            throw new Error('network failure');
        });

        await expect(invokeTask({ taskName: 'PopulateSchedulerTask' }))
            .rejects.toThrow('network failure');

        expect(capturedToken).toBeTruthy();
        expect(consumeInvocationToken(capturedToken!)).toBeUndefined();
    });
});
