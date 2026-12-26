// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

/**
 * Props accepted by the `<TeamDot>` component.
 */
interface TeamDotProps {
    /**
     * Optional CSS class name forwarded to the dot element. Intentionally accepted even when no
     * call site passes it directly, because MUI `<Chip icon={...} />` injects `.MuiChip-icon` via
     * `React.cloneElement`.
     */
    className?: string;

    /**
     * CSS colour value for the dot (light mode when `colourDark` is also supplied).
     * Defaults to `'primary.main'`.
     */
    colour?: string;

    /**
     * Optional dark-mode CSS colour override for the dot.
     */
    colourDark?: string;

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

/**
 * Props accepted by the `<TeamLabel>` component.
 */
interface TeamLabelProps {
    colour?: string;
    colourDark?: string;
    name: string;
}

/**
 * Compact `<TeamDot>` + overline team name row shared across team-scoped cards and editors.
 */
export function TeamLabel(props: TeamLabelProps) {
    return (
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <TeamDot colour={props.colour} colourDark={props.colourDark} />
            <Typography color="textSecondary" variant="overline">
                {props.name}
            </Typography>
        </Stack>
    );
}
