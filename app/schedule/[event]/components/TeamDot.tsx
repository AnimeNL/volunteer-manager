// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

interface TeamDotProps {
    /**
     * Optional CSS class name forwarded to the dot element. Intentionally accepted even when no
     * call site passes it directly, because MUI `<Chip icon={...} />` injects `.MuiChip-icon` via
     * `React.cloneElement`.
     */
    className?: string;
    colour?: string;
    colourDark?: string;
    muted?: boolean;
    size?: 6 | 8 | 10;
}

/** Compact circular colour indicator shared across team hubs, notes, rosters, and shift details. */
export function TeamDot(props: TeamDotProps) {
    const { className, colour = 'primary.main', colourDark, muted = false, size = 8 } = props;

    return (
        <Box
            className={className}
            component="span"
            sx={{
                bgcolor: colour,
                borderRadius: '50%',
                flexShrink: 0,
                height: size,
                opacity: muted ? 0.45 : undefined,
                width: size,
                ...(colourDark && colourDark !== colour && {
                    '.dark &': { bgcolor: colourDark },
                }),
            }} />
    );
}

interface TeamLabelProps {
    colour?: string;
    colourDark?: string;
    name: string;
}

/** Compact `<TeamDot>` + overline team name row shared across team-scoped cards and editors. */
export function TeamLabel(props: TeamLabelProps) {
    return (
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <TeamDot colour={props.colour} colourDark={props.colourDark} />
            <Typography color="textSecondary" variant="overline">{props.name}</Typography>
        </Stack>
    );
}
