// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState, useSyncExternalStore } from 'react';

const kNoopSubscribe = () => () => {};

/**
 * Returns whether the current browser supports the native Web Share API (`navigator.share`),
 * always returning `false` during server rendering to prevent hydration mismatches.
 */
function useCanWebShare(): boolean {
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
async function copyShiftLink(text: string): Promise<boolean> {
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
async function shareShiftLink(payload: {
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

/**
 * Shared client hook encapsulating Web Share capability detection, clipboard copy, error state,
 * and copied confirmation state for shift offer and swap invite links.
 */
export function useShiftLinkShare() {
    const canWebShare = useCanWebShare();
    const [ copied, setCopied ] = useState(false);
    const [ error, setError ] = useState<string | undefined>();

    async function copy(text: string) {
        if (await copyShiftLink(text))
            setCopied(true);
        else
            setError('Unable to copy link automatically.');
    }

    async function share(payload: { text?: string; title: string; url: string },
        errorMessage = 'Unable to share link automatically.')
    {
        const result = await shareShiftLink(payload);
        if (result === 'copied')
            setCopied(true);
        else if (result === 'failed')
            setError(errorMessage);
    }

    return { canWebShare, copied, copy, error, setCopied, setError, share };
}
