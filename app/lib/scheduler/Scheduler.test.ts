// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { MockScheduler } from './MockScheduler';

describe('Scheduler', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });
    it('maintains a priority queue of the to-be-executed tasks', async () => {
        const scheduler = new MockScheduler();

        const resultArray: string[] = [];

        scheduler.registerTask('MyFirstTask', async () => { resultArray.push('first'); });
        scheduler.registerTask('MySecondTask', async () => { resultArray.push('second'); });

        scheduler.queueTask({ taskName: 'MyFirstTask' }, /* delayMs= */ 5);  // order: 1
        scheduler.queueTask({ taskName: 'MyFirstTask' }, /* delayMs= */ 25);  // order: 5
        scheduler.queueTask({ taskName: 'MyFirstTask' }, /* delayMs= */ 10);  // order: 2

        scheduler.queueTask({ taskName: 'MySecondTask' }, /* delayMs= */ 20);  // order: 4
        scheduler.queueTask({ taskName: 'MySecondTask' }, /* delayMs= */ 15);  // order: 3
        scheduler.queueTask({ taskName: 'MySecondTask' }, /* delayMs= */ 30);  // order: 6

        expect(scheduler.taskQueueSize).toBe(6);

        while (resultArray.length < 6) {
            vi.advanceTimersByTime(5);
            await scheduler.execute();
        }

        expect(scheduler.taskQueueSize).toBe(0);

        expect(resultArray).toStrictEqual(
            [ 'first', 'first', 'second', 'second', 'first', 'second' ]);
    });

    it('has the ability to clear all scheduled tasks', async () => {
        const scheduler = new MockScheduler();

        let resultCounter = 0;

        scheduler.registerTask('MyTask', async () => { resultCounter++; });

        scheduler.queueTask({ taskName: 'MyTask' }, /* delayMs= */ 5);
        scheduler.queueTask({ taskName: 'MyTask' }, /* delayMs= */ 10);
        scheduler.queueTask({ taskName: 'MyTask' }, /* delayMs= */ 15);
        scheduler.queueTask({ taskName: 'MyTask' }, /* delayMs= */ 20);

        expect(scheduler.taskQueueSize).toBe(4);

        while (resultCounter < 2) {
            vi.advanceTimersByTime(5);
            await scheduler.execute();
        }

        expect(scheduler.taskQueueSize).toBe(2);

        scheduler.clearTasks();

        expect(scheduler.taskQueueSize).toBe(0);

        for (let iteration = 0; iteration < 4; ++iteration) {
            vi.advanceTimersByTime(5);
            await scheduler.execute();
        }

        expect(resultCounter).toBe(2);  // unchanged
    });

    it('accepts fractional delayMs values when queueing tasks', async () => {
        const scheduler = new MockScheduler();

        const results: string[] = [];
        scheduler.registerTask('First', async () => { results.push('first'); });
        scheduler.registerTask('Second', async () => { results.push('second'); });

        scheduler.queueTask({ taskName: 'Second' }, /* delayMs= */ 5.7);
        scheduler.queueTask({ taskName: 'First' }, /* delayMs= */ -0.4);

        expect(scheduler.taskQueueSize).toBe(2);

        while (results.length < 2) {
            vi.advanceTimersByTime(5);
            await scheduler.execute();
        }

        expect(scheduler.taskQueueSize).toBe(0);
        expect(results).toStrictEqual([ 'first', 'second' ]);
    });

    it('re-queues a task when invocation throws and retries on subsequent execute()', async () => {
        const scheduler = new MockScheduler();

        let attempts = 0;
        scheduler.registerTask('FlakyTask', async () => {
            attempts++;
            if (attempts === 1)
                throw new Error('Transient failure');
        });

        scheduler.queueTask({ taskName: 'FlakyTask' }, /* delayMs= */ 0);
        expect(scheduler.taskQueueSize).toBe(1);

        await expect(scheduler.execute()).rejects.toThrow('Transient failure');
        expect(attempts).toBe(1);
        expect(scheduler.taskQueueSize).toBe(1);

        await scheduler.execute();
        expect(attempts).toBe(2);
        expect(scheduler.taskQueueSize).toBe(0);
    });

    it('preserves tasks queued by clearTasks() + queueTask() during invocation', async () => {
        const scheduler = new MockScheduler();

        const executed: string[] = [];
        scheduler.registerTask('Populate', async () => {
            executed.push('populate');
            scheduler.clearTasks();
            scheduler.queueTask({ taskName: 'FollowUp' }, /* delayMs= */ 0);
        });
        scheduler.registerTask('FollowUp', async () => {
            executed.push('followup');
        });

        scheduler.queueTask({ taskName: 'Populate' }, /* delayMs= */ 0);

        await scheduler.execute();
        expect(executed).toStrictEqual([ 'populate' ]);
        expect(scheduler.taskQueueSize).toBe(1);

        await scheduler.execute();
        expect(executed).toStrictEqual([ 'populate', 'followup' ]);
        expect(scheduler.taskQueueSize).toBe(0);
    });
});
