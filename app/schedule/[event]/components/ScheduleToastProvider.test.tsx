// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';

import { snackbarClasses } from '@mui/material/Snackbar';

import { ScheduleToastProvider, useScheduleToast } from './ScheduleToastProvider';

function ToastHarness(props: {
    onReady: (api: ReturnType<typeof useScheduleToast>) => void;
}) {
    const api = useScheduleToast();
    useEffect(() => {
        props.onReady(api);
    }, [ api, props ]);

    return null;
}

describe('ScheduleToastProvider', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    function setup() {
        let api!: ReturnType<typeof useScheduleToast>;
        render(
            <ScheduleToastProvider>
                <ToastHarness onReady={next => { api = next; }} />
            </ScheduleToastProvider>,
        );
        return api;
    }

    function flushExit() {
        act(() => {
            vi.advanceTimersByTime(300);
        });
    }

    it('displays consecutive toasts in FIFO order without overwriting an active Undo toast', () => {
        const api = setup();

        act(() => {
            api.showToast({
                action: { label: 'Undo', onClick: vi.fn() },
                durationMs: 6000,
                key: 'tile-ticket',
                message: 'Ticket tile hidden',
            });
            api.showToast({
                action: { label: 'Undo', onClick: vi.fn() },
                durationMs: 6000,
                key: 'tile-hotel',
                message: 'Hotel tile hidden',
            });
        });

        expect(screen.getByText('Ticket tile hidden')).toBeTruthy();
        expect(screen.queryByText('Hotel tile hidden')).toBeNull();

        act(() => {
            vi.advanceTimersByTime(6000);
        });
        flushExit();

        expect(screen.getByText('Hotel tile hidden')).toBeTruthy();
    });

    it('coalesces rapid same-key toasts while preserving distinct queued toasts', () => {
        const api = setup();

        act(() => {
            api.showToast({ key: 'fav-1', message: 'Added to favourites', tone: 'success' });
            api.showToast({ key: 'other', message: 'Reminder saved', tone: 'success' });
            api.showToast({ key: 'fav-2', message: 'First v1' });
            api.showToast({ key: 'fav-2', message: 'First v2' });
        });

        expect(screen.getByText('Added to favourites')).toBeTruthy();

        act(() => {
            api.showToast({ key: 'fav-1', message: 'Removed from favourites', tone: 'success' });
        });
        flushExit();

        expect(screen.getByText('Removed from favourites')).toBeTruthy();

        act(() => {
            api.dismissToast();
        });
        flushExit();
        expect(screen.getByText('Reminder saved')).toBeTruthy();

        act(() => {
            api.dismissToast();
        });
        flushExit();
        expect(screen.getByText('First v2')).toBeTruthy();
    });

    it('dismisses queued and active toasts by key without disturbing unrelated toasts', () => {
        const api = setup();

        act(() => {
            api.showToast({ key: 'a', message: 'Toast A' });
            api.showToast({ key: 'b', message: 'Toast B' });
            api.showToast({ key: 'c', message: 'Toast C' });
        });

        act(() => {
            api.dismissToast('b');
        });
        expect(screen.getByText('Toast A')).toBeTruthy();

        act(() => {
            api.dismissToast('a');
        });
        flushExit();

        expect(screen.getByText('Toast C')).toBeTruthy();
    });

    it('tracks the maximum registered bottom offset and releases idempotently', () => {
        const api = setup();

        let releaseSmall!: () => void;
        let releaseLarge!: () => void;

        act(() => {
            api.showToast({ message: 'Offset test' });
            releaseSmall = api.registerOffset(32);
            releaseLarge = api.registerOffset(64);
        });

        const getOffset = () =>
            document.querySelector<HTMLElement>(`.${snackbarClasses.root}`)
                ?.style.getPropertyValue('--schedule-toast-offset');

        expect(getOffset()).toBe('64px');

        act(() => {
            releaseLarge();
            releaseLarge();
        });
        expect(getOffset()).toBe('32px');

        act(() => {
            releaseSmall();
        });
        expect(getOffset()).toBe('0px');
    });
});
