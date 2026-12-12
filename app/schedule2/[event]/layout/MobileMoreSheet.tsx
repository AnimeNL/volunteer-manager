// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { NavigationData } from '../lib/navigationTypes';
import { BottomSheet } from '../components/BottomSheet';
import { NavigationSheetList } from './NavigationItem';
import { SecondaryNavigationItems } from './NavigationList';

/**
 * Props accepted by the <MobileMoreSheet> component.
 */
interface MobileMoreSheetProps {
    /**
     * Streamed volunteer navigation data, when authenticated.
     */
    data?: NavigationData;

    /**
     * Called when the bottom sheet should close.
     */
    onClose: () => void;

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
 * Bottom drawer surfaced from the "More" tab in the mobile floating pill bar, hosting secondary
 * schedule routes synced with the desktop sidebar.
 */
export function MobileMoreSheet(props: MobileMoreSheetProps) {
    const { data, onClose, open, relativePathname } = props;
    if (!data)
        return null;

    return (
        <BottomSheet onClose={onClose} open={open}>
            <NavigationSheetList>
                <SecondaryNavigationItems
                    data={data}
                    onNavigate={onClose}
                    relativePathname={relativePathname} />
            </NavigationSheetList>
        </BottomSheet>
    );
}
