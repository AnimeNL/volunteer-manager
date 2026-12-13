// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

/**
 * Props accepted by `<OverviewCardFooterContent>`.
 */
interface OverviewCardFooterContentProps {
    chevron?: boolean;
    imminent?: boolean;
    timing: string;
    title: string;
    titleVariant?: 'body2' | 'subtitle2';
    trailingSpacer?: boolean;
}

/**
 * Shared compact "Up next" footer row layout (32px arrow slot, truncated label, tabular timing,
 * and optional navigation chevron) used by `<OverviewShiftCard>` and `<OverviewBackupCard>`.
 */
export function OverviewCardFooterContent(props: OverviewCardFooterContentProps) {
    const {
        chevron = false,
        imminent = false,
        timing,
        title,
        titleVariant = 'body2',
        trailingSpacer = false,
    } = props;

    return (
        <Stack
            direction="row"
            spacing={1.5}
            sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
            <FooterIconSlot>
                <ArrowForwardIcon fontSize="small" />
            </FooterIconSlot>
            <Typography
                color="textPrimary"
                noWrap
                sx={{ flex: '1 1 auto', minWidth: 0 }}
                variant={titleVariant}>
                {title}
            </Typography>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
                <Typography
                    color={imminent ? 'warning.main' : 'textSecondary'}
                    sx={{
                        fontVariantNumeric: 'tabular-nums',
                        mr: trailingSpacer ? 4 : 0,
                        whiteSpace: 'nowrap',
                    }}
                    variant="caption">
                    {timing}
                </Typography>
                { chevron &&
                    <ChevronRightIcon fontSize="small" sx={{ color: 'text.secondary' }} /> }
            </Stack>
        </Stack>
    );
}

const FooterIconSlot = styled(Box)(({ theme }) => ({
    alignItems: 'center',
    color: (theme.vars || theme).palette.text.secondary,
    display: 'flex',
    flexShrink: 0,
    justifyContent: 'center',
    width: 32,
}));
