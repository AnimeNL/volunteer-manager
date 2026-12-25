// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { ViewTransition } from 'react';

import Stack from '@mui/material/Stack';

import { PageScrollReset } from './PageScrollReset';
import { PullToRefresh } from './PullToRefresh';

import { kMobileNavigationClearance, kSheetBorderRadiusPx } from '../Constants';

/**
 * Props accepted by the <Page> component.
 */
interface PageProps {
    /**
     * Optional banner rendered flush at the top of the mobile sheet without outer padding.
     */
    banner?: React.ReactNode;

    /**
     * When true, removes mobile sheet inner padding and vertical scrolling so full-bleed views
     * (such as the interactive festival map) fill the entire sheet beneath `<Header>`.
     */
    edgeToEdge?: boolean;

    /**
     * Optional page header rendered in the outer shell above the rounded sheet on mobile, and as
     * the leading element inside the sheet on desktop.
     */
    header?: React.ReactNode;
}

/**
 * Standard page container for the schedule portal. Wraps route transitions and places the mobile
 * `m3.sheet` surface beneath the optional `<Header>` while keeping desktop content unified inside
 * the layout's outer sheet.
 */
export function Page(props: React.PropsWithChildren<PageProps>) {
    const { banner, children, edgeToEdge = false, header } = props;
    const hasBanner = Boolean(banner);

    return (
        <ViewTransition enter="schedule-page-enter" exit="schedule-page-exit" default="none">
            {header}
            <Stack useFlexGap sx={{
                bgcolor: { xs: 'm3.sheet', md: 'transparent' },
                borderRadius: {
                    xs: `${kSheetBorderRadiusPx}px ${kSheetBorderRadiusPx}px 0 0`,
                    md: 0,
                },
                flex: '1 1 auto',
                gap: hasBanner ? { xs: 1.5, md: 0 } : 0,
                minHeight: { xs: 0, md: 'auto' },
                minWidth: 0,
                overflow: edgeToEdge ? { xs: 'hidden', md: 'visible' } : undefined,
                overflowY: edgeToEdge
                    ? { xs: 'hidden', md: 'visible' }
                    : { xs: 'auto', md: 'visible' },
                overscrollBehaviorY: { xs: 'contain', md: 'auto' },
                position: { xs: 'relative', md: 'static' },
            }}>
                <PullToRefresh />
                <PageScrollReset />
                {banner}
                <Stack spacing={1.5} useFlexGap sx={{
                    flex: '1 1 auto',
                    pb: edgeToEdge ? 0 : { xs: kMobileNavigationClearance, md: 0 },
                    position: edgeToEdge ? { xs: 'relative', md: 'static' } : undefined,
                    pt: edgeToEdge || hasBanner ? 0 : { xs: 1.5, md: 0 },
                    px: edgeToEdge ? 0 : { xs: 1.5, md: 0 },
                }}>
                    {children}
                </Stack>
            </Stack>
        </ViewTransition>
    );
}
