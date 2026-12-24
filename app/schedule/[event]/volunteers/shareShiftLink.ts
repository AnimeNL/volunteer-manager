// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useSyncExternalStore } from 'react';

const kNoopSubscribe = () => () => {};

/**
 * Returns whether the current browser supports the native Web Share API (`navigator.share`),
 * always returning `false` during server rendering to prevent hydration mismatches.
 */
export function useCanWebShare(): boolean {
    return useSyncExternalStore(
        kNoopSubscribe,
        () => typeof navigator !== 'undefined' && typeof navigator.share === 'function',
        () => false);
}

/**
 * Resolves a relative schedule URL against `window.location.origin` so shared and copied links
 * are always absolute even when a team domain is not configured.
 */
export function toAbsoluteScheduleUrl(urlOrPath: string): string {
    if (urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://'))
        return urlOrPath;

    if (typeof window !== 'undefined')
        return new URL(urlOrPath, window.location.origin).toString();

    return urlOrPath;
}

/**
 * Copies `text` to the system clipboard, returning `true` when the write succeeds.
 */
export async function copyShiftLink(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

/**
 * Opens the native share sheet for a shift or swap link when available, falling back to copying
 * the message and URL to the clipboard otherwise.
 */
export async function shareShiftLink(payload: {
    text?: string;
    title: string;
    url: string;
}): Promise<'cancelled' | 'copied' | 'failed' | 'shared'> {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
            await navigator.share({
                text: payload.text,
                title: payload.title,
                url: payload.url,
            });
            return 'shared';
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError')
                return 'cancelled';
        }
    }

    const fallbackText = payload.text ? `${payload.text} ${payload.url}` : payload.url;
    return (await copyShiftLink(fallbackText)) ? 'copied' : 'failed';
}
