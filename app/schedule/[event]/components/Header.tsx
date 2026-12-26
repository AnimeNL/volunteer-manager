// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import Box from '@mui/material/Box';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import MuiLink from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { IconBadge } from './IconBadge';

interface HeaderProps {
    actions?: React.ReactNode;
    description?: React.ReactNode;
    icon?: React.ReactNode;
    leading?: React.ReactNode;
    parent?: { href: string; label: string };
    title: React.ReactNode;
}

/**
 * Shared Material Design 3 page header for the schedule portal. Sits directly on the outer shell
 * above the content sheet on mobile and renders frameless at the top of the sheet on desktop.
 */
export function Header(props: HeaderProps) {
    const { actions, description, icon, leading, parent, title } = props;

    return (
        <Stack component="section" direction="row" spacing={1.75} sx={{
            alignItems: 'center',
            borderBottom: { md: 1 },
            borderColor: { md: 'divider' },
            flexShrink: 0,
            pb: { xs: 0.5, md: 1.5 },
            pt: { xs: 0.5, md: 0 },
            px: { xs: 1.5, md: 0 },
        }}>
            { leading ?? <IconBadge size="lg">{icon}</IconBadge> }
            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                <Typography component="h1" noWrap variant="h6">{title}</Typography>
                { (!!parent || !!description) &&
                    <Typography color="textSecondary" component="div" noWrap variant="body2">
                        { !!parent &&
                            <MuiLink
                                color="primary"
                                component={Link}
                                href={parent.href}
                                sx={{
                                    alignItems: 'center',
                                    display: 'inline-flex',
                                    flexShrink: 0,
                                    fontWeight: 500,
                                    verticalAlign: 'bottom',
                                }}
                                underline="hover">
                                <ChevronLeftIcon fontSize="inherit" sx={{ ml: -0.375 }} />
                                {parent.label}
                            </MuiLink> }
                        { !!parent && !!description && ' · ' }
                        {description}
                    </Typography> }
            </Box>
            { !!actions &&
                <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', flexShrink: 0 }}>
                    {actions}
                </Stack> }
        </Stack>
    );
}
