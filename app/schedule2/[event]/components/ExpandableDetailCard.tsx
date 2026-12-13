// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { styled } from '@mui/material/styles';

import { kCardBorderRadiusPx } from '../Constants';

/**
 * Props accepted by `<ExpandableDetailCard>`.
 */
interface ExpandableDetailCardProps {
    /**
     * Left-aligned byline or metadata rendered in the card header row.
     */
    header?: React.ReactNode;

    /**
     * Optional right-aligned action or status adornment rendered opposite `header`.
     */
    headerAction?: React.ReactNode;

    /**
     * Vertical spacing between children inside the detail card. Defaults to `0.5`.
     */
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
            <DetailCard spacing={spacing} useFlexGap>
                { (!!header || !!headerAction) &&
                    <Stack direction="row" spacing={1} useFlexGap sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        minWidth: 0,
                    }}>
                        { !!header && <BylineRow>{header}</BylineRow> }
                        {headerAction}
                    </Stack> }
                {children}
            </DetailCard>
        </Box>
    );
}

const DetailCard = styled(Stack)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.sheet,
    borderRadius: kCardBorderRadiusPx,
    // Tighter vertical padding is intentional to keep the byline flush with the card header.
    padding: theme.spacing(1.25, 1.5),
}));

const BylineRow = styled(Box)(({ theme }) => ({
    alignItems: 'baseline',
    columnGap: theme.spacing(0.75),
    display: 'flex',
    flexWrap: 'wrap',
    minWidth: 0,
}));
