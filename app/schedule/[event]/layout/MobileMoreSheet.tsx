// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';

import type { SecondaryNavigationData } from '../lib/navigationTypes';
import { NavigationSheetList } from './NavigationItem';
import { NavigationUtilityRow } from './NavigationUtilityRow';
import { SecondaryNavigationItems } from './NavigationList';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the <MobileMoreSheet> component.
 */
interface MobileMoreSheetProps {
    /**
     * Streamed volunteer navigation data, when authenticated.
     */
    data?: SecondaryNavigationData;

    /**
     * Called when the bottom sheet should close.
     */
    onClose: () => void;

    /**
     * Called when the user triggers the Help quick action from the sheet.
     */
    onOpenHelp: () => void;

    /**
     * Whether the bottom sheet is currently open.
     */
    open: boolean;

    /**
     * Current pathname relative to the event schedule root.
     */
    relativePathname: string;
}

/**
 * Bottom drawer surfaced from the "More" tab in the mobile floating pill bar, hosting the
 * `[Map | Help]` quick-action pills and secondary schedule routes synced with the desktop sidebar.
 */
export function MobileMoreSheet(props: MobileMoreSheetProps) {
    const { data, onClose, onOpenHelp, open, relativePathname } = props;
    if (!data)
        return null;

    const hasUtilityRow = data.hasMap || !!data.emergencyHref;

    function handleOpenHelp() {
        onClose();
        onOpenHelp();
    }

    return (
        <Drawer anchor="bottom" onClose={onClose} open={open}>
            <Box sx={{
                p: 1.5,
                pb: 'calc(12px + env(safe-area-inset-bottom, 0px))',
            }}>
                <Box aria-hidden="true" sx={{
                    bgcolor: 'divider',
                    borderRadius: `${kPillBorderRadius}px`,
                    height: 4,
                    mb: 1,
                    mx: 'auto',
                    width: 36,
                }} />
                { hasUtilityRow &&
                    <>
                        <NavigationUtilityRow
                            emergencyHref={data.emergencyHref}
                            eventSlug={data.eventSlug}
                            hasMap={data.hasMap}
                            onHelpAction={handleOpenHelp}
                            onNavigate={onClose}
                            relativePathname={relativePathname}
                            variant="sheet" />
                        <Divider sx={{ my: 1 }} />
                    </> }
                <NavigationSheetList>
                    <SecondaryNavigationItems
                        data={data}
                        onNavigate={onClose}
                        relativePathname={relativePathname} />
                </NavigationSheetList>
            </Box>
        </Drawer>
    );
}
