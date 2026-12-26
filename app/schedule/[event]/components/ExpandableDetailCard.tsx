// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';

import { kCardBorderRadiusPx } from '../Constants';

/**
 * Props accepted by `<ExpandableDetailCard>`.
 */
interface ExpandableDetailCardProps {
    header?: React.ReactNode;
    headerAction?: React.ReactNode;
    spacing?: number;
}

/**
 * Sunken `m3.sheet` detail card rendered inside an expanded `<ExpandableScheduleRow>`, shared by
 * Duty Book incident rows and Feedback history rows.
 */
export function ExpandableDetailCard(props: React.PropsWithChildren<ExpandableDetailCardProps>) {
    const { children, header, headerAction, spacing = 0.5 } = props;

    return (
        <Box sx={{ pb: 1.5, px: 1.5 }}>
            <Stack spacing={spacing} useFlexGap sx={{
                bgcolor: 'm3.sheet',
                borderRadius: `${kCardBorderRadiusPx}px`,
                // Tighter vertical padding keeps the byline flush with the card header.
                px: 1.5,
                py: 1.25,
            }}>
                { (!!header || !!headerAction) &&
                    <Stack direction="row" spacing={1} useFlexGap sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        minWidth: 0,
                    }}>
                        { !!header &&
                            <Box sx={{
                                alignItems: 'baseline',
                                columnGap: 0.75,
                                display: 'flex',
                                flexWrap: 'wrap',
                                minWidth: 0,
                            }}>
                                {header}
                            </Box> }
                        {headerAction}
                    </Stack> }
                {children}
            </Stack>
        </Box>
    );
}
