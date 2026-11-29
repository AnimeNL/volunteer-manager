// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the `<BottomSheet>` component.
 */
interface BottomSheetProps {
    onClose: () => void;
    open: boolean;
    padding?: 1.5 | 2;
}

/**
 * Shared mobile bottom `<Drawer>` with an M3 drag-handle pill and safe-area bottom inset padding.
 */
export function BottomSheet(props: React.PropsWithChildren<BottomSheetProps>) {
    const { children, onClose, open, padding = 1.5 } = props;
    const baseBottomPx = padding === 2 ? 16 : 12;

    return (
        <Drawer anchor="bottom" onClose={onClose} open={open}>
            <Box sx={{
                p: padding,
                pb: `calc(${baseBottomPx}px + env(safe-area-inset-bottom, 0px))`,
            }}>
                <Box sx={{
                    bgcolor: 'divider',
                    borderRadius: kPillBorderRadius,
                    height: 4,
                    mb: 1.5,
                    mx: 'auto',
                    width: 36,
                }} />
                {children}
            </Box>
        </Drawer>
    );
}
