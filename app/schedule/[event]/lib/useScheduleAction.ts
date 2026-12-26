// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import type { ServerActionResult } from '@lib/serverAction';
import { useScheduleToast } from '../components/ScheduleToastProvider';

/**
 * Options controlling transition guarding, optimistic callbacks, refresh, and toast feedback in
 * `useScheduleAction()`.
 */
interface ScheduleActionOptions<T extends ServerActionResult> {
    errorMessage?: string;
    guardPending?: boolean;
    onError?: () => void;
    onStart?: () => void;
    onSuccess?: (result: Extract<T, { success: true }>) => void;
    refresh?: boolean;
    successMessage?: string | ((result: Extract<T, { success: true }>) => string | undefined);
    toastKey?: string;
}

/**
 * Runs a schedule Server Action inside a React transition with optional pending guard, synchronous
 * `onStart` hook (for React 19 `useOptimistic`), optional `router.refresh()`, and coalesced toast
 * notifications via `useScheduleToast()`.
 */
export function useScheduleAction() {
    const router = useRouter();
    const { showToast } = useScheduleToast();
    const [ pending, startTransition ] = useTransition();

    function notify(message: string, tone: 'error' | 'success', key?: string) {
        showToast({ durationMs: tone === 'success' ? 2500 : 4000, key, message, tone });
    }

    function run<T extends ServerActionResult>(
        action: () => Promise<T>, options: ScheduleActionOptions<T> = {})
    {
        if (options.guardPending && pending)
            return;

        startTransition(async () => {
            options.onStart?.();
            try {
                const result = await action();
                if (!result.success) {
                    options.onError?.();
                    notify(result.error ?? options.errorMessage ?? 'Something went wrong.',
                        'error', options.toastKey);
                    return;
                }

                const succeeded = result as Extract<T, { success: true }>;
                options.onSuccess?.(succeeded);
                const message = typeof options.successMessage === 'function'
                    ? options.successMessage(succeeded)
                    : options.successMessage;
                if (message)
                    notify(message, 'success', options.toastKey);
                if (options.refresh)
                    router.refresh();
            } catch {
                options.onError?.();
                notify(options.errorMessage ?? 'Something went wrong.', 'error', options.toastKey);
            }
        });
    }

    return { pending, run };
}
