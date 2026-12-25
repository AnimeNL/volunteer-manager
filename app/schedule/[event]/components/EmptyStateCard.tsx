// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { IconBadge, type IconBadgeTone } from './IconBadge';
import { mixColor } from '../lib/scheduleStyles';

/**
 * Maps an `<IconBadge>` tone to the CSS variable driving the outer concentric halo wash.
 */
function resolveHaloColor(tone: IconBadgeTone): string {
    switch (tone) {
        case 'error':
            return 'var(--mui-palette-error-main)';
        case 'info':
            return 'var(--mui-palette-info-main)';
        case 'warning':
            return 'var(--mui-palette-warning-main)';
        case 'muted':
            return 'var(--mui-palette-text-disabled)';
        case 'secondary':
            return 'var(--mui-palette-primary-main)';
    }
}

/**
 * Props accepted by the `<EmptyStateCard>` component.
 */
interface EmptyStateCardProps {
    /**
     * Optional primary action rendered beneath the empty-state description.
     */
    action?: React.ReactNode;

    /**
     * Optional status pill rendered between the medallion and the heading.
     */
    badge?: React.ReactNode;

    /**
     * Explanatory message describing why no content is shown.
     */
    description: React.ReactNode;

    /**
     * Optional icon displayed inside a centred tonal medallion.
     */
    icon?: React.ReactNode;

    /**
     * Optional heading shown above the description.
     */
    title?: React.ReactNode;

    /**
     * Semantic heading element rendered for `title`. Defaults to `'h2'`.
     */
    titleComponent?: 'h1' | 'h2';

    /**
     * Typography variant for `title`. Defaults to `'subtitle1'`.
     */
    titleVariant?: 'h6' | 'subtitle1';

    /**
     * Tonal palette role for the optional medallion icon badge. Defaults to `'secondary'`.
     */
    tone?: IconBadgeTone;
}

/**
 * Shared Material Design 3 empty-state surface card displaying a centred tonal medallion, optional
 * status pill, heading, balanced description, and optional action control.
 */
export function EmptyStateCard(props: EmptyStateCardProps) {
    const {
        action,
        badge,
        description,
        icon,
        title,
        titleComponent = 'h2',
        titleVariant = 'subtitle1',
        tone = 'secondary',
    } = props;

    return (
        <Card>
            <CardContent sx={{ px: 3, py: 4 }}>
                <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center' }} useFlexGap>
                    { !!icon &&
                        <Box
                            aria-hidden="true"
                            sx={{
                                alignItems: 'center',
                                bgcolor: mixColor(resolveHaloColor(tone), 12),
                                borderRadius: '50%',
                                display: 'inline-flex',
                                height: 88,
                                justifyContent: 'center',
                                width: 88,
                            }}>
                            <IconBadge size="xl" tone={tone}>
                                {icon}
                            </IconBadge>
                        </Box> }
                    {badge}
                    <Stack spacing={0.5} sx={{ alignItems: 'center', maxWidth: 360 }}>
                        { !!title &&
                            <Typography component={titleComponent} variant={titleVariant}>
                                {title}
                            </Typography> }
                        <Typography color="textSecondary" variant="body2">
                            {description}
                        </Typography>
                    </Stack>
                    { !!action &&
                        <Box sx={{ mt: 0.5 }}>
                            {action}
                        </Box> }
                </Stack>
            </CardContent>
        </Card>
    );
}
