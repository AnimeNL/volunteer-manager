// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef } from 'react';

interface UseScrollIntoViewOnExpandOptions {
    /**
     * When `false`, suppresses automatic scrolling when `expanded` becomes `true` (for example on
     * a default-expanded row that was not targeted by a deep link). Defaults to `true`.
     */
    enabled?: boolean;
}

/**
 * Scrolls the returned element ref into view when `expanded` transitions to `true` via URL /
 * deep-link navigation (skipping scrolls triggered by direct user clicks), respecting
 * `prefers-reduced-motion`.
 */
export function useScrollIntoViewOnExpand<T extends HTMLElement>(
    expanded: boolean, options?: UseScrollIntoViewOnExpandOptions)
{
    const elementRef = useRef<T>(null);
    const toggledByUserRef = useRef(false);
    const scrollEnabled = options?.enabled ?? true;

    useEffect(() => {
        if (!expanded)
            return;

        if (toggledByUserRef.current) {
            toggledByUserRef.current = false;
            return;
        }

        if (!scrollEnabled)
            return;

        const frameId = window.requestAnimationFrame(() => {
            const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            elementRef.current?.scrollIntoView({
                behavior: reducedMotion ? 'auto' : 'smooth',
                block: 'center',
            });
        });

        return () => window.cancelAnimationFrame(frameId);
    }, [ expanded, scrollEnabled ]);

    function markUserToggle() {
        if (!expanded)
            toggledByUserRef.current = true;
    }

    return { elementRef, markUserToggle };
}
