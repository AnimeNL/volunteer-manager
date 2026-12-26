// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useEffectEvent, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { styled } from '@mui/material/styles';

import { floatingPillShadow, omitProps } from '../lib/scheduleStyles';

import { kDesktopBreakpointPx, kPillBorderRadius } from '../Constants';

const kActivationThresholdPx = 68;
const kDirectionLockSlopPx = 8;
const kMaxPullDistancePx = 104;
const kMinRefreshDisplayMs = 450;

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
 * Material Design 3 pull-to-refresh gesture handler, floating circular progress indicator, and
 * pathname-triggered scroll reset for the mobile `<Page>` scroll sheet.
 */
export function PullToRefresh() {
    const pathname = usePathname();
    const router = useRouter();
    const [ isPending, startTransition ] = useTransition();

    const indicatorRef = useRef<HTMLDivElement>(null);
    const dialRef = useRef<HTMLSpanElement>(null);
    const previousPathnameRef = useRef<string>(pathname);
    const [ active, setActive ] = useState<boolean>(false);
    const [ armed, setArmed ] = useState<boolean>(false);
    const [ dragging, setDragging ] = useState<boolean>(false);
    const [ minDisplayActive, setMinDisplayActive ] = useState<boolean>(false);

    const refreshing = isPending || minDisplayActive;
    const isRefreshing = useEffectEvent(() => refreshing);
    const onRefresh = useEffectEvent(() => {
        startTransition(() => {
            router.refresh();
        });
    });

    // Reset the mobile scroll container whenever sibling dynamic routes reuse the sheet.
    useEffect(() => {
        if (previousPathnameRef.current === pathname)
            return;
        previousPathnameRef.current = pathname;

        const container = indicatorRef.current?.parentElement;
        if (container && container.scrollTop > 0)
            container.scrollTop = 0;
    }, [ pathname ]);

    useEffect(() => {
        if (typeof window.matchMedia === 'function' &&
            window.matchMedia(`(min-width: ${kDesktopBreakpointPx}px)`).matches)
        {
            return;
        }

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
            setActive(false);
            setArmed(false);
            indicatorRef.current?.style.removeProperty('--ptr-opacity');
            indicatorRef.current?.style.removeProperty('--ptr-translate-y');
        };

        const triggerRefresh = () => {
            if (navigator.onLine === false)
                return;
            setMinDisplayActive(true);
            clearTimeout(minDisplayTimer);
            minDisplayTimer = setTimeout(() => setMinDisplayActive(false), kMinRefreshDisplayMs);
            onRefresh();
        };

        const handleTouchStart = (event: TouchEvent) => {
            if (isRefreshing() || event.touches.length !== 1 || container.scrollTop > 0)
                return;
            const overflowY = getComputedStyle(container).overflowY;
            if (overflowY !== 'auto' && overflowY !== 'scroll')
                return;
            if (hasBlockingTouchAncestor(event.target, container))
                return;

            startX = event.touches[0].clientX;
            startY = event.touches[0].clientY;
            currentPull = 0;
            gestureState = 'pending';
        };

        const handleTouchMove = (event: TouchEvent) => {
            if (gestureState === 'idle' || gestureState === 'ignored' || event.touches.length !== 1)
                return;

            const deltaX = event.touches[0].clientX - startX;
            const deltaY = event.touches[0].clientY - startY;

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
            currentPull = deltaY <= 0 ? 0 : kMaxPullDistancePx * (1 - Math.exp(-deltaY / 160));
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

    const isActive = refreshing || active;

    return (
        <IndicatorHost
            active={isActive}
            aria-hidden={!isActive}
            aria-label={refreshing ? 'Refreshing schedule' : undefined}
            dragging={dragging}
            ref={indicatorRef}
            refreshing={refreshing}
            role={refreshing ? 'status' : undefined}>
            { refreshing && <CircularProgress color="primary" size={20} thickness={4.5} /> }
            { !refreshing &&
                <Box component="span" ref={dialRef} sx={{ display: 'inline-flex' }}>
                    <CircularProgress
                        size={20}
                        sx={{ color: armed ? 'primary.main' : 'text.secondary' }}
                        thickness={4.5}
                        value={armed ? 88 : 60}
                        variant="determinate" />
                </Box> }
        </IndicatorHost>
    );
}

const IndicatorHost = styled(Box, {
    shouldForwardProp: omitProps('active', 'dragging', 'refreshing'),
})<{ active: boolean; dragging: boolean; refreshing: boolean }>(({ theme }) => ({
    alignItems: 'center',
    backgroundColor: (theme.vars || theme).palette.m3.floatingNav,
    borderRadius: kPillBorderRadius,
    display: 'flex',
    height: 40,
    justifyContent: 'center',
    left: '50%',
    opacity: 'var(--ptr-opacity, 0)',
    pointerEvents: 'none',
    position: 'absolute',
    top: 0,
    transform: 'translate(-50%, var(--ptr-translate-y, -44px)) scale(0.75)',
    transition: theme.transitions.create([ 'opacity', 'transform' ], {
        duration: theme.transitions.duration.short,
    }),
    width: 40,
    willChange: 'transform, opacity',
    zIndex: theme.zIndex.appBar,
    ...floatingPillShadow(theme, 'indicator'),
    [theme.breakpoints.up('md')]: { display: 'none' },
    variants: [
        {
            props: { active: true },
            style: { transform: 'translate(-50%, var(--ptr-translate-y, -44px)) scale(1)' },
        },
        {
            props: { refreshing: true },
            style: { opacity: 1, transform: 'translate(-50%, 12px) scale(1)' },
        },
        { props: { dragging: true }, style: { transition: 'none' } },
    ],
}));
