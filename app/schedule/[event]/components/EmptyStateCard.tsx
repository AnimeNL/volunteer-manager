// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { IconBadge, type IconBadgeTone } from './IconBadge';
import { mixColor } from '../lib/scheduleStyles';

const kHaloColors: Record<IconBadgeTone, string> = {
    error: 'var(--mui-palette-error-main)',
    info: 'var(--mui-palette-info-main)',
    muted: 'var(--mui-palette-text-disabled)',
    secondary: 'var(--mui-palette-primary-main)',
    warning: 'var(--mui-palette-warning-main)',
};

interface EmptyStateCardProps {
    action?: React.ReactNode;
    badge?: React.ReactNode;
    description: React.ReactNode;
    icon?: React.ReactNode;
    title?: React.ReactNode;
    titleComponent?: 'h1' | 'h2';
    titleVariant?: 'h6' | 'subtitle1';
    tone?: IconBadgeTone;
}

/**
 * Shared Material Design 3 empty-state surface card displaying a centred tonal medallion, optional
 * status pill, heading, balanced description, and optional action control.
 */
export function EmptyStateCard(props: EmptyStateCardProps) {
    const {
        action, badge, description, icon, title, titleComponent = 'h2',
        titleVariant = 'subtitle1', tone = 'secondary',
    } = props;

    return (
        <Card>
            <CardContent sx={{ px: 3, py: 4 }}>
                <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center' }} useFlexGap>
                    { !!icon &&
                        <Box aria-hidden="true" sx={{
                            alignItems: 'center',
                            bgcolor: mixColor(kHaloColors[tone], 12),
                            borderRadius: '50%',
                            display: 'inline-flex',
                            height: 88,
                            justifyContent: 'center',
                            width: 88,
                        }}>
                            <IconBadge size="xl" tone={tone}>{icon}</IconBadge>
                        </Box> }
                    {badge}
                    <Stack spacing={0.5} sx={{ alignItems: 'center', maxWidth: 360 }}>
                        { !!title &&
                            <Typography component={titleComponent} variant={titleVariant}>
                                {title}
                            </Typography> }
                        <Typography color="textSecondary" variant="body2">{description}</Typography>
                    </Stack>
                    { !!action && <Box sx={{ mt: 0.5 }}>{action}</Box> }
                </Stack>
            </CardContent>
        </Card>
    );
}
