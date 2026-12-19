// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ReactNode } from 'react';

import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Stack from '@mui/material/Stack';

import { BannerHeading, BannerSubtitle } from '../components/EventBannerChrome';
import { OverviewBanner } from './OverviewBanner';
import { mixColor } from '../lib/scheduleStyles';

/**
 * Props accepted by the `<NardoAdvice>` component.
 */
interface NardoAdviceProps {
    /**
     * Piece of Del a Rie Advies to display inside the banner.
     */
    children: ReactNode;

    /**
     * Optional destination URL navigated to when the banner is activated. When omitted, the banner
     * renders as a static, non-interactive card.
     */
    href?: string;
}

/**
 * Full-bleed banner card displaying a rotating piece of Del a Rie Advies on the schedule overview,
 * matching the visual grammar of the event banner.
 */
export function NardoAdvice(props: NardoAdviceProps) {
    const { children, href } = props;

    return (
        <OverviewBanner
            badge="Ad"
            badgeSx={{ letterSpacing: '0.06em', px: 1, textTransform: 'uppercase' }}
            contentPt={6}
            href={href}
            imagePosition="center 68%"
            imageSrc="/images/theme/del-a-rie-advies.jpg">
            <Stack spacing={0.25} sx={{ flex: '1 1 auto', minWidth: 0 }}>
                <BannerHeading surface="dark" variant="body2" sx={{ fontWeight: 500 }}>
                    {children}
                </BannerHeading>
                <BannerSubtitle surface="dark" variant="caption">
                    Del a Rie Advies
                </BannerSubtitle>
            </Stack>
            { !!href &&
                <ChevronRightIcon
                    aria-hidden="true"
                    data-banner-chevron=""
                    fontSize="small"
                    sx={{
                        color: mixColor('var(--mui-palette-common-white)', 82),
                        flexShrink: 0,
                        transition: 'transform 200ms cubic-bezier(0.4, 0, 0.2, 1)',
                        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
                    }} /> }
        </OverviewBanner>
    );
}
