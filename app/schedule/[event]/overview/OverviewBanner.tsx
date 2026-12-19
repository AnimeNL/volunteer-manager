// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ReactNode } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { BannerScrim } from '../components/EventBannerChrome';
import { InteractiveSurface } from '../components/InteractiveSurface';
import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by `<OverviewBanner>`.
 */
interface OverviewBannerProps {
    badge?: ReactNode;
    badgeSx?: Record<string, unknown>;
    children: ReactNode;
    contentPt?: number;
    href?: string;
    imagePosition?: string;
    imageSrc: string;
}

/**
 * Shared full-bleed banner card used by `<NardoAdvice>` and `<OverviewCompletedCard>`.
 */
export function OverviewBanner(props: OverviewBannerProps) {
    const {
        badge,
        badgeSx,
        children,
        contentPt = 6,
        href,
        imagePosition = 'center',
        imageSrc,
    } = props;

    const frameSx = {
        alignItems: 'flex-end',
        display: 'flex',
        minHeight: { xs: 148, md: 200 },
        overflow: 'hidden',
        position: 'relative',
    };

    const inner = (
        <>
            <Box
                alt=""
                aria-hidden="true"
                component="img"
                data-banner-artwork=""
                src={imageSrc}
                sx={{
                    height: '100%',
                    inset: 0,
                    objectFit: 'cover',
                    objectPosition: imagePosition,
                    position: 'absolute',
                    transition: href ? 'transform 300ms cubic-bezier(0.0, 0, 0.2, 1)' : undefined,
                    width: '100%',
                    '@media (prefers-reduced-motion: reduce)': {
                        transition: 'none',
                    },
                }} />
            <BannerScrim aria-hidden="true" surface="dark" />
            { !!badge &&
                <Typography
                    sx={{
                        backdropFilter: 'blur(6px)',
                        bgcolor: mixColor('var(--mui-palette-common-black)', 68),
                        borderRadius: kPillBorderRadius,
                        color: 'common.white',
                        fontWeight: 600,
                        lineHeight: 1.4,
                        pointerEvents: 'none',
                        position: 'absolute',
                        px: 1.25,
                        right: 10,
                        top: 10,
                        ...badgeSx,
                    }}
                    variant="caption">
                    {badge}
                </Typography> }
            <Stack
                direction="row"
                spacing={1.5}
                sx={{
                    alignItems: 'flex-end',
                    pb: 1.5,
                    pointerEvents: 'none',
                    position: 'relative',
                    pt: contentPt,
                    px: 1.5,
                    width: '100%',
                }}>
                {children}
            </Stack>
        </>
    );

    if (href) {
        return (
            <Card>
                <InteractiveSurface
                    href={href}
                    surface="none"
                    sx={{
                        ...frameSx,
                        textAlign: 'left',
                        textDecoration: 'none',
                        width: '100%',
                        '&:hover [data-banner-artwork]': { transform: 'scale(1.035)' },
                        '&:hover [data-banner-chevron]': { transform: 'translateX(2px)' },
                        '@media (prefers-reduced-motion: reduce)': {
                            '&:hover [data-banner-artwork], &:hover [data-banner-chevron]': {
                                transform: 'none',
                            },
                        },
                    }}>
                    {inner}
                </InteractiveSurface>
            </Card>
        );
    }

    return <Card sx={frameSx}>{inner}</Card>;
}
