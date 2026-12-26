// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';

/**
 * Props accepted by `<ResponsiveLabel>`.
 */
interface ResponsiveLabelProps {
    /**
     * Full label rendered from the `sm` breakpoint upwards (and when no `short` variant differs).
     */
    full: string;

    /**
     * Compact label rendered below `sm` when horizontal space is constrained.
     */
    short?: string;
}

/**
 * Renders `short` on narrow mobile viewports (`xs`) and `full` from `sm` upwards.
 */
export function ResponsiveLabel(props: ResponsiveLabelProps) {
    const { full, short } = props;
    if (!short || short === full)
        return full;

    return (
        <>
            <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>{short}</Box>
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{full}</Box>
        </>
    );
}
