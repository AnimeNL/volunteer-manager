// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { TeamDot } from './TeamDot';

/**
 * Props accepted by the `<TeamLabel>` component.
 */
interface TeamLabelProps {
    color?: string;
    name: string;
}

/**
 * Compact `<TeamDot>` + overline team name row shared across team-scoped cards and editors.
 */
export function TeamLabel(props: TeamLabelProps) {
    return (
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <TeamDot color={props.color} />
            <Typography color="textSecondary" sx={{ lineHeight: 1.4 }} variant="overline">
                {props.name}
            </Typography>
        </Stack>
    );
}
