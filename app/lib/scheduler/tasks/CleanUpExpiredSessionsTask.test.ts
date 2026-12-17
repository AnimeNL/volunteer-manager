// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { CleanUpExpiredSessionsTask } from './CleanUpExpiredSessionsTask';
import { TaskContext } from '../TaskContext';

const mockReadSetting = vi.fn();

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
}));

describe('CleanUpExpiredSessionsTask', () => {
    beforeEach(() => {
        mockReadSetting.mockReset();
    });

    it('skips pruning when the configured interval is zero', async () => {
        mockReadSetting.mockResolvedValueOnce(0);

        const context = TaskContext.forEphemeralTask('CleanUpExpiredSessionsTask', {});
        context.setIntervalForRepeatingTask(/* initial= */ 1000, /* force= */ true);

        const task = new CleanUpExpiredSessionsTask(context);

        const result = await task.execute();
        expect(result).toBe(true);
        expect(context.intervalMsForTesting).toBe(
            CleanUpExpiredSessionsTask.kDefaultIntervalDays * 86400 * 1000);
    });
});
