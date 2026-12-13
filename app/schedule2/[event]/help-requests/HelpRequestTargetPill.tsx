// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';

import type { DisplayHelpRequestTarget } from '@lib/database/Types';

import { kHelpRequestColours } from '@app/admin/organisation/displays/requests/HelpRequestColours';
import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by `<HelpRequestTargetPill>`.
 */
interface HelpRequestTargetPillProps {
    label: string;
    target: DisplayHelpRequestTarget;
}

/**
 * Compact colour-coded pill identifying the target team for a display help request.
 */
export function HelpRequestTargetPill(props: HelpRequestTargetPillProps) {
    const [ foreground, background ] = kHelpRequestColours[props.target];

    return (
        <Box
            component="span"
            sx={{
                alignItems: 'center',
                backgroundColor: background,
                borderRadius: kPillBorderRadius,
                color: foreground,
                display: 'inline-flex',
                flexShrink: 0,
                fontSize: '0.6875rem',
                fontWeight: 600,
                lineHeight: 1.4,
                px: 1,
                py: 0.25,
                whiteSpace: 'nowrap',
            }}>
            {props.label}
        </Box>
    );
}
