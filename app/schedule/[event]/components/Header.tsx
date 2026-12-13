// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { IconBadge } from './IconBadge';

/**
 * Props accepted by the <Header> component.
 */
interface HeaderProps {
    /**
     * Optional right-aligned header actions, typically a series of MUI `<IconButton>` elements.
     */
    actions?: React.ReactNode;

    /**
     * Optional single-line description displayed beneath the title.
     */
    description?: React.ReactNode;

    /**
     * Leading icon rendered inside the tonal squircle badge. Ignored when `leading` is provided.
     */
    icon?: React.ReactNode;

    /**
     * Optional custom leading element (such as a volunteer `<Avatar>`) rendered in place of the
     * default `<IconBadge>` squircle.
     */
    leading?: React.ReactNode;

    /**
     * Primary page heading.
     */
    title: React.ReactNode;
}

/**
 * Shared Material Design 3 page header for the schedule portal. Sits directly on the outer shell
 * above the content sheet on mobile and renders frameless at the top of the sheet on desktop.
 */
export function Header(props: HeaderProps) {
    return (
        <Stack component="section" direction="row" spacing={1.75} sx={{
            alignItems: 'center',
            borderBottom: { md: 1 },
            borderColor: { md: 'divider' },
            flexShrink: 0,
            px: { xs: 1.5, md: 0 },
            pt: { xs: 0.5, md: 0 },
            pb: { xs: 0.5, md: 1.5 },
        }}>
            { props.leading ?? <IconBadge size="lg">{props.icon}</IconBadge> }
            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                <Typography component="h1" variant="h6" noWrap>
                    {props.title}
                </Typography>
                { !!props.description &&
                    <Typography component="div" variant="body2" color="textSecondary" noWrap>
                        {props.description}
                    </Typography> }
            </Box>
            { !!props.actions &&
                <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', flexShrink: 0 }}>
                    {props.actions}
                </Stack> }
        </Stack>
    );
}
