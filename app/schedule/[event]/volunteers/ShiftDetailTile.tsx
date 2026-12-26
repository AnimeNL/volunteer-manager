// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

/**
 * Reusable tonal tile for shift details and swap comparison summaries.
 */
export function ShiftDetailTile(props: React.PropsWithChildren<{
    halfWidth: boolean;
    heading: React.ReactNode;
    highlight?: boolean;
    trailing?: React.ReactNode;
}>) {
    return (
        <Grid size={{ xs: 12, md: props.halfWidth ? 6 : 12 }}>
            <Stack spacing={0.75} sx={{
                bgcolor: 'm3.sheet',
                borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                boxShadow: props.highlight
                    ? 'inset 0 0 0 1.5px var(--mui-palette-primary-main)'
                    : undefined,
                px: 1.5,
                py: 1.25,
            }}>
                <Stack direction="row" spacing={1} sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minWidth: 0,
                }}>
                    <Typography
                        color={props.highlight ? 'primary' : 'textSecondary'}
                        variant="overline">
                        {props.heading}
                    </Typography>
                    {props.trailing}
                </Stack>
                {props.children}
            </Stack>
        </Grid>
    );
}

/**
 * Side-by-side "You give up" and "You take" shift comparison tiles shared by the swap creation
 * dialog and the swap review page.
 */
export function ShiftSwapTiles(props: {
    giveUp: { time: string; title: string };
    take: { time: string; title: string };
}) {
    return (
        <Grid container spacing={1.5}>
            <ShiftDetailTile halfWidth heading="You give up">
                <Typography variant="subtitle2">{props.giveUp.title}</Typography>
                <Typography color="textSecondary" variant="caption">
                    {props.giveUp.time}
                </Typography>
            </ShiftDetailTile>
            <ShiftDetailTile halfWidth heading="You take" highlight>
                <Typography variant="subtitle2">{props.take.title}</Typography>
                <Typography color="textSecondary" variant="caption">
                    {props.take.time}
                </Typography>
            </ShiftDetailTile>
        </Grid>
    );
}
