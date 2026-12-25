// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { render } from '@testing-library/react';
import { ScheduleAutoRefresh } from './ScheduleAutoRefresh';
import { mockRouter } from '@lib/test/nextMocks';

const refreshMock = mockRouter.refresh;

describe('ScheduleAutoRefresh', () => {
    let hasFocusValue = true;

    function setVisibilityState(state: DocumentVisibilityState) {
        Object.defineProperty(document, 'visibilityState', {
            configurable: true,
            value: state,
        });
    }

    function setOnline(online: boolean) {
        Object.defineProperty(navigator, 'onLine', {
            configurable: true,
            value: online,
        });
    }

    beforeEach(() => {
        vi.useFakeTimers();
        refreshMock.mockClear();

        hasFocusValue = true;
        vi.spyOn(document, 'hasFocus').mockImplementation(() => hasFocusValue);
        setVisibilityState('visible');
        setOnline(true);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('pauses periodic refreshes while blurred or hidden', () => {
        render(<ScheduleAutoRefresh intervalSeconds={60} />);

        hasFocusValue = false;
        window.dispatchEvent(new Event('blur'));

        vi.advanceTimersByTime(300_000);
        expect(refreshMock).not.toHaveBeenCalled();

        hasFocusValue = true;
        setVisibilityState('hidden');
        document.dispatchEvent(new Event('visibilitychange'));

        vi.advanceTimersByTime(300_000);
        expect(refreshMock).not.toHaveBeenCalled();
    });

    it('refreshes on cadence, rate-limits focus regain, deduplicates events, and resets timer',
        () =>
    {
        render(<ScheduleAutoRefresh intervalSeconds={60} />);

        // Early focus regain (< 30s) is ignored and regular 60s cadence fires.
        hasFocusValue = false;
        window.dispatchEvent(new Event('blur'));
        vi.advanceTimersByTime(20_000);
        hasFocusValue = true;
        window.dispatchEvent(new Event('focus'));
        expect(refreshMock).not.toHaveBeenCalled();

        vi.advanceTimersByTime(39_999);
        expect(refreshMock).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(refreshMock).toHaveBeenCalledTimes(1);

        // After 45s (>= 30s), back-to-back visibilitychange + focus fire once and reset timer.
        hasFocusValue = false;
        setVisibilityState('hidden');
        document.dispatchEvent(new Event('visibilitychange'));
        vi.advanceTimersByTime(45_000);
        hasFocusValue = true;
        setVisibilityState('visible');
        document.dispatchEvent(new Event('visibilitychange'));
        window.dispatchEvent(new Event('focus'));
        expect(refreshMock).toHaveBeenCalledTimes(2);

        vi.advanceTimersByTime(59_999);
        expect(refreshMock).toHaveBeenCalledTimes(2);
        vi.advanceTimersByTime(1);
        expect(refreshMock).toHaveBeenCalledTimes(3);
    });

    it('skips refreshes while offline and refreshes when connectivity returns', () => {
        render(<ScheduleAutoRefresh intervalSeconds={60} />);

        setOnline(false);
        vi.advanceTimersByTime(60_000);
        expect(refreshMock).not.toHaveBeenCalled();

        setOnline(true);
        window.dispatchEvent(new Event('online'));
        expect(refreshMock).toHaveBeenCalledTimes(1);
    });
});
