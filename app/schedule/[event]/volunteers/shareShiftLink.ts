// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { copyTextToClipboard } from '../lib/clipboard';
import { useScheduleToast } from '../components/ScheduleToastProvider';

const kCopiedResetMs = 2000;
const kNoopSubscribe = () => () => {};

/**
 * Shared client hook encapsulating Web Share capability detection, clipboard copy, error state,
 * and copied confirmation state for shift offer and swap invite links.
 */
export function useShiftLinkShare() {
    const { showToast } = useScheduleToast();
    const canWebShare = useSyncExternalStore(
        kNoopSubscribe,
        () => typeof navigator !== 'undefined' && typeof navigator.share === 'function',
        () => false);
    const [ copied, setCopied ] = useState(false);
    const [ error, setError ] = useState<string | undefined>();
    const resetTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(() => () => {
        if (resetTimerRef.current !== undefined)
            clearTimeout(resetTimerRef.current);
    }, []);

    function markCopied() {
        if (resetTimerRef.current !== undefined)
            clearTimeout(resetTimerRef.current);

        setCopied(true);
        showToast({
            durationMs: 2500,
            key: 'schedule-copy-link',
            message: 'Link copied to clipboard',
            tone: 'success',
        });
        resetTimerRef.current = setTimeout(() => {
            setCopied(false);
            resetTimerRef.current = undefined;
        }, kCopiedResetMs);
    }

    async function copy(text: string) {
        if (await copyTextToClipboard(text))
            markCopied();
        else
            setError('Unable to copy link automatically.');
    }

    async function share(payload: { text?: string; title: string; url: string },
        errorMessage = 'Unable to share link automatically.')
    {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share(payload);
                return;
            } catch (err) {
                if (err instanceof DOMException && err.name === 'AbortError')
                    return;
            }
        }

        const fallbackText = payload.text ? `${payload.text} ${payload.url}` : payload.url;
        if (await copyTextToClipboard(fallbackText))
            markCopied();
        else
            setError(errorMessage);
    }

    return { canWebShare, copied, copy, error, setError, share };
}
