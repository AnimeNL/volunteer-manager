// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

interface OverviewHeroRowProps {
    chevronColor?: string;
    label: string;
    labelColor?: 'error' | 'primary';
    leading: React.ReactNode;
    subtitle?: React.ReactNode;
    timing: string;
    title: string;
    trailingSpacer?: boolean;
}

/** Shared hero row layout used by `<OverviewShiftCard>` and `<OverviewHelpRequestsCard>`. */
export function OverviewHeroRow(props: OverviewHeroRowProps) {
    const { chevronColor = 'primary.main', label, labelColor = 'primary', leading, subtitle,
        timing, title, trailingSpacer = false } = props;

    return (
        <Stack
            direction="row"
            spacing={1.5}
            sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
            {leading}
            <Box sx={{ flex: '1 1 auto', minWidth: 0, pr: trailingSpacer ? 4.5 : 0 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <Typography color={labelColor} component="span" variant="overline">
                        {label}
                    </Typography>
                    <Typography color="textSecondary" component="span" variant="caption">
                        ·
                    </Typography>
                    <Typography color="textSecondary" component="span" variant="caption">
                        {timing}
                    </Typography>
                </Stack>
                <Typography color="textPrimary" noWrap sx={{ mt: 0.25 }} variant="subtitle2">
                    {title}
                </Typography>
                { !!subtitle &&
                    <Typography color="textSecondary" component="div" noWrap variant="body2">
                        {subtitle}
                    </Typography> }
            </Box>
            <ChevronRightIcon fontSize="small" sx={{ color: chevronColor, flexShrink: 0 }} />
        </Stack>
    );
}

interface OverviewCardFooterContentProps {
    chevron?: boolean;
    imminent?: boolean;
    timing: React.ReactNode;
    title: string;
    titleVariant?: 'body2' | 'subtitle2';
    trailingSpacer?: boolean;
}

/**
 * Shared compact "Up next" footer row layout (32px arrow slot, truncated label, tabular timing,
 * and optional navigation chevron) used by `<OverviewShiftCard>` and `<OverviewBackupCard>`.
 */
export function OverviewCardFooterContent(props: OverviewCardFooterContentProps) {
    const { chevron = false, imminent = false, timing, title, titleVariant = 'body2',
        trailingSpacer = false } = props;

    return (
        <Stack
            direction="row"
            spacing={1.5}
            sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
            <Box sx={{
                alignItems: 'center',
                color: 'text.secondary',
                display: 'flex',
                flexShrink: 0,
                justifyContent: 'center',
                width: 32,
            }}>
                <ArrowForwardIcon fontSize="small" />
            </Box>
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
                    sx={{ mr: trailingSpacer ? 4 : 0, whiteSpace: 'nowrap' }}
                    variant="caption">
                    {timing}
                </Typography>
                { chevron &&
                    <ChevronRightIcon fontSize="small" sx={{ color: 'text.secondary' }} /> }
            </Stack>
        </Stack>
    );
}
