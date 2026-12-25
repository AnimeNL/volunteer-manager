// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';

/**
 * Props accepted by the `<EmptyStateCard>` component.
 */
interface EmptyStateCardProps {
    /**
     * Optional primary action rendered beneath the empty-state description.
     */
    action?: React.ReactNode;

    /**
     * Explanatory message describing why no content is shown.
     */
    description: React.ReactNode;

    /**
     * Optional heading shown above the description.
     */
    title?: React.ReactNode;
}

/**
 * Shared empty-state surface card displaying a secondary message, optional heading, and optional
 * action control.
 */
export function EmptyStateCard(props: EmptyStateCardProps) {
    return (
        <Card>
            <CardContent>
                { !!props.title &&
                    <Typography variant="h6" gutterBottom>
                        {props.title}
                    </Typography> }
                <Typography variant="body2" color="textSecondary">
                    {props.description}
                </Typography>
                { !!props.action &&
                    <Box sx={{ mt: 2 }}>
                        {props.action}
                    </Box> }
            </CardContent>
        </Card>
    );
}
