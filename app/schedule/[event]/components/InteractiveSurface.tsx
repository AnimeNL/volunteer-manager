// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useEffect, useRef, useState } from 'react';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import type { SxProps, Theme } from '@mui/material/styles';
import ButtonBase from '@mui/material/ButtonBase';
import { styled } from '@mui/material/styles';

import { cardHoverSurface, omitProps } from '../lib/scheduleStyles';

/**
 * Remounts MUI `<TouchRipple>` surfaces after Next.js `<Activity mode="hidden">` transitions so
 * in-flight ripples are not stranded and replayed on back navigation.
 */
function useActivityRippleKey() {
    const interactedRef = useRef(false);
    const [ rippleKey, setRippleKey ] = useState<number>(0);

    useEffect(() => () => {
        if (interactedRef.current) {
            interactedRef.current = false;
            setRippleKey(key => key + 1);
        }
    }, []);

    return { markInteracted: () => { interactedRef.current = true; }, rippleKey };
}

type InteractiveSurfaceVariant = 'card' | 'none' | 'transparent';

interface InteractiveSurfaceProps {
    className?: string;
    'data-active'?: true;
    href: string;
    onClick?: () => void;
    style?: React.CSSProperties;
    surface?: InteractiveSurfaceVariant;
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

const SurfaceButton = styled(ButtonBase, {
    shouldForwardProp: omitProps('surface'),
})<{ surface: InteractiveSurfaceVariant }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const transition = theme.transitions.create('background-color', {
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
                style: { transition, '&:hover': { backgroundColor: palette.action.hover } },
            },
            {
                props: { surface: 'card' },
                style: {
                    backgroundColor: palette.background.paper,
                    borderRadius: theme.shape.borderRadius,
                    color: palette.text.primary,
                    overflow: 'hidden',
                    transition,
                    '&:hover': { backgroundColor: cardHoverSurface(theme) },
                },
            },
        ],
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<{ surface: InteractiveSurfaceVariant }>>;
