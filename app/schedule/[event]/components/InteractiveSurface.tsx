// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useEffect, useRef, useState } from 'react';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import type { SxProps, Theme } from '@mui/material/styles';
import ButtonBase from '@mui/material/ButtonBase';
import { styled } from '@mui/material/styles';

import { cardHoverSurface } from '../lib/scheduleStyles';

/**
 * Returns a key that increments when a route is hidden via Next.js `<Activity mode="hidden">`
 * after the surface was interacted with, remounting MUI `<TouchRipple>` surfaces so in-flight
 * ripples are not stranded and replayed on back navigation.
 */
function useActivityRippleKey(): {
    markInteracted: () => void;
    rippleKey: number;
} {
    const interactedRef = useRef(false);
    const [ rippleKey, setRippleKey ] = useState<number>(0);

    useEffect(() => () => {
        if (interactedRef.current) {
            interactedRef.current = false;
            setRippleKey(key => key + 1);
        }
    }, []);

    return {
        markInteracted: () => { interactedRef.current = true; },
        rippleKey,
    };
}

/**
 * Surface presentation modes supported by `<InteractiveSurface>`.
 */
type InteractiveSurfaceVariant = 'card' | 'none' | 'transparent';

/**
 * Props accepted by the `<InteractiveSurface>` component.
 */
interface InteractiveSurfaceProps {
    /**
     * Optional CSS class name forwarded to the underlying `<ButtonBase>` (e.g. from `styled()`).
     */
    className?: string;

    /**
     * Optional active-state marker forwarded to the underlying `<ButtonBase>`.
     */
    'data-active'?: true;

    /**
     * Destination URL navigated to when the surface is activated.
     */
    href: string;

    /**
     * Optional inline styles forwarded to the underlying `<ButtonBase>`.
     */
    style?: React.CSSProperties;

    /**
     * Surface presentation: `'transparent'` (default) for rows inside cards, `'card'` for
     * standalone rounded paper cards with tonal hover tinting, or `'none'` for callers that own
     * their own background and hover styling.
     */
    surface?: InteractiveSurfaceVariant;

    /**
     * Optional MUI `sx` overrides forwarded to the underlying `<ButtonBase>`.
     */
    sx?: SxProps<Theme>;
}

/**
 * Reusable interactive client link surface wrapping MUI `<ButtonBase component={Link}>` with
 * `<Activity>`-safe ripple remounting.
 */
export function InteractiveSurface(props: React.PropsWithChildren<InteractiveSurfaceProps>) {
    const { children, href, surface = 'transparent', ...rest } = props;
    const { markInteracted, rippleKey } = useActivityRippleKey();

    return (
        <SurfaceButton
            {...rest}
            key={rippleKey}
            component={Link}
            href={href}
            onKeyDown={markInteracted}
            onPointerDown={markInteracted}
            surface={surface}>
            {children}
        </SurfaceButton>
    );
}

/**
 * Styled `<ButtonBase>` link primitive supporting transparent rows, paper cards, and unstyled
 * custom surfaces.
 */
const SurfaceButton = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'surface',
})<{ surface: InteractiveSurfaceVariant }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const backgroundTransition = theme.transitions.create('background-color', {
        duration: theme.transitions.duration.shorter,
    });

    return {
        display: 'flex',
        textAlign: 'left',
        textDecoration: 'none',
        width: '100%',

        variants: [
            {
                props: { surface: 'transparent' },
                style: {
                    transition: backgroundTransition,

                    '&:hover': {
                        backgroundColor: palette.action.hover,
                    },
                },
            },
            {
                props: { surface: 'card' },
                style: {
                    backgroundColor: palette.background.paper,
                    borderRadius: theme.shape.borderRadius,
                    color: palette.text.primary,
                    overflow: 'hidden',
                    transition: backgroundTransition,

                    '&:hover': {
                        backgroundColor: cardHoverSurface(theme),
                    },
                },
            },
        ],
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<{ surface: InteractiveSurfaceVariant }>>;
