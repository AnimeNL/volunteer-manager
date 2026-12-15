// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Damped pull distance (in pixels) required to arm and trigger a soft `router.refresh()`.
 */
const kActivationThresholdPx = 68;

/**
 * Minimum finger movement (in pixels) before locking the gesture as vertical vs horizontal.
 */
const kDirectionLockSlopPx = 8;

/**
 * Maximum visual travel distance (in pixels) for the floating refresh indicator.
 */
const kMaxPullDistancePx = 104;

/**
 * Minimum time (in milliseconds) the spinner remains visible so fast refreshes feel deliberate.
 */
const kMinRefreshDisplayMs = 450;

/**
 * Resting vertical offset (in pixels) where the indicator hovers while a refresh is in flight.
 */
const kRefreshingOffsetPx = 56;

/**
 * Returns whether any ancestor between `target` and `boundary` is already scrolled down or owns its
 * own touch gestures (`touch-action: none`), so pulling inside a nested scroll or pan/zoom
 * surface (such as the festival map) does not hijack its gesture.
 */
function hasBlockingTouchAncestor(target: EventTarget | null, boundary: HTMLElement): boolean {
    let current: Element | null = target instanceof Element ? target : null;
    while (current && current !== boundary) {
        if (current.scrollTop > 0 || getComputedStyle(current).touchAction === 'none')
            return true;

        current = current.parentElement;
    }

    return false;
}

/**
 * Applies asymptotic rubber-band resistance to a raw downward touch delta.
 */
function computePullDistance(deltaY: number): number {
    if (deltaY <= 0)
        return 0;

    return kMaxPullDistancePx * (1 - Math.exp(-deltaY / 160));
}

/**
 * Touch-gesture state machine for mobile pull-to-refresh. Attaches to `indicatorRef`'s parent
 * scroll container and triggers a soft `router.refresh()` when pulled past the activation threshold
 * at `scrollTop === 0`.
 */
export function usePullToRefresh() {
    const router = useRouter();
    const routerRef = useRef(router);

    const [ isPending, startTransition ] = useTransition();

    const indicatorRef = useRef<HTMLDivElement>(null);
    const dialRef = useRef<HTMLSpanElement>(null);
    const [ active, setActive ] = useState<boolean>(false);
    const [ armed, setArmed ] = useState<boolean>(false);
    const [ dragging, setDragging ] = useState<boolean>(false);
    const [ minDisplayActive, setMinDisplayActive ] = useState<boolean>(false);

    const refreshing = isPending || minDisplayActive;
    const refreshingRef = useRef<boolean>(refreshing);

    useEffect(() => {
        routerRef.current = router;
        refreshingRef.current = refreshing;
    }, [ refreshing, router ]);

    useEffect(() => {
        const indicator = indicatorRef.current;
        if (!indicator)
            return;

        if (refreshing) {
            indicator.style.setProperty('--ptr-opacity', '1');
            indicator.style.setProperty('--ptr-translate-y', `${kRefreshingOffsetPx - 44}px`);
        } else if (!dragging) {
            indicator.style.removeProperty('--ptr-opacity');
            indicator.style.removeProperty('--ptr-translate-y');
        }
    }, [ dragging, refreshing ]);

    useEffect(() => {
        const container = indicatorRef.current?.parentElement;
        if (!container)
            return;

        let gestureState: 'idle' | 'ignored' | 'pending' | 'pulling' = 'idle';
        let startX = 0;
        let startY = 0;
        let currentPull = 0;
        let minDisplayTimer: ReturnType<typeof setTimeout> | undefined;

        const applyDragStyles = (pull: number) => {
            const indicator = indicatorRef.current;
            if (indicator) {
                const progress = Math.min(1, pull / kActivationThresholdPx);
                indicator.style.setProperty(
                    '--ptr-opacity', `${pull > 0 ? Math.min(1, progress * 1.35) : 0}`);
                indicator.style.setProperty('--ptr-translate-y', `${pull - 44}px`);

                if (dialRef.current) {
                    dialRef.current.style.transform =
                        `rotate(${Math.round(progress * 270 - 90)}deg)`;
                }
            }

            setActive(pull > 0);
            setArmed(pull >= kActivationThresholdPx);
        };

        const resetGesture = () => {
            gestureState = 'idle';
            currentPull = 0;
            setDragging(false);
            applyDragStyles(0);
        };

        const triggerRefresh = () => {
            if (navigator.onLine === false)
                return;

            setMinDisplayActive(true);
            clearTimeout(minDisplayTimer);
            minDisplayTimer = setTimeout(() => setMinDisplayActive(false), kMinRefreshDisplayMs);

            startTransition(() => {
                routerRef.current.refresh();
            });
        };

        const handleTouchStart = (event: TouchEvent) => {
            if (refreshingRef.current || event.touches.length !== 1 || container.scrollTop > 0)
                return;

            const overflowY = getComputedStyle(container).overflowY;
            if (overflowY !== 'auto' && overflowY !== 'scroll')
                return;

            if (hasBlockingTouchAncestor(event.target, container))
                return;

            const touch = event.touches[0];
            startX = touch.clientX;
            startY = touch.clientY;
            currentPull = 0;
            gestureState = 'pending';
        };

        const handleTouchMove = (event: TouchEvent) => {
            if (gestureState === 'idle' || gestureState === 'ignored' || event.touches.length !== 1)
                return;

            const touch = event.touches[0];
            const deltaX = touch.clientX - startX;
            const deltaY = touch.clientY - startY;

            if (gestureState === 'pending') {
                if (Math.abs(deltaX) < kDirectionLockSlopPx &&
                    Math.abs(deltaY) < kDirectionLockSlopPx)
                {
                    return;
                }

                if (deltaY <= 0 || Math.abs(deltaX) >= deltaY) {
                    gestureState = 'ignored';
                    return;
                }

                gestureState = 'pulling';
                setDragging(true);
            }

            event.preventDefault();
            currentPull = deltaY <= 0 ? 0 : computePullDistance(deltaY);
            applyDragStyles(currentPull);
        };

        const handleTouchEnd = (event: TouchEvent) => {
            if (event.touches.length > 0)
                return;

            if (gestureState !== 'pulling') {
                gestureState = 'idle';
                return;
            }

            const shouldRefresh = currentPull >= kActivationThresholdPx;
            resetGesture();

            if (shouldRefresh)
                triggerRefresh();
        };

        container.addEventListener('touchstart', handleTouchStart, { passive: true });
        container.addEventListener('touchmove', handleTouchMove, { passive: false });
        container.addEventListener('touchend', handleTouchEnd, { passive: true });
        container.addEventListener('touchcancel', resetGesture, { passive: true });

        return () => {
            clearTimeout(minDisplayTimer);
            container.removeEventListener('touchstart', handleTouchStart);
            container.removeEventListener('touchmove', handleTouchMove);
            container.removeEventListener('touchend', handleTouchEnd);
            container.removeEventListener('touchcancel', resetGesture);
        };
    }, []);

    return {
        active: refreshing || active,
        armed,
        dialRef,
        dragging,
        indicatorRef,
        refreshing,
    };
}
