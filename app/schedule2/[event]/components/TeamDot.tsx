// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';

/**
 * Props accepted by the `<TeamDot>` component.
 */
interface TeamDotProps {
    /**
     * CSS colour value for the dot. Defaults to `'primary.main'`.
     */
    color?: string;

    /**
     * Whether to dim the dot (e.g. for past or finished shifts).
     */
    muted?: boolean;

    /**
     * Diameter of the circular indicator in pixels. Defaults to `8`.
     */
    size?: 6 | 8 | 10;
}

/**
 * Compact circular colour indicator shared across team hubs, volunteer notes, rosters, and shift
 * details.
 */
export function TeamDot(props: TeamDotProps) {
    const { color = 'primary.main', muted = false, size = 8 } = props;

    return (
        <Box
            component="span"
            sx={{
                bgcolor: color,
                borderRadius: '50%',
                flexShrink: 0,
                height: size,
                opacity: muted ? 0.45 : undefined,
                width: size,
            }} />
    );
}
