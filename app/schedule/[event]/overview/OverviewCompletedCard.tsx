// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';

/**
 * Celebratory M3 card displayed on the schedule overview once a volunteer has completed all of
 * their assigned shifts for the festival.
 */
export function OverviewCompletedCard() {
    return (
        <Card sx={{ overflow: 'hidden' }}>
            <Box
                aria-hidden="true"
                sx={{
                    aspectRatio: '3.5',
                    backgroundImage: 'url(/images/theme/job-completed.jpg)',
                    backgroundPosition: 'center',
                    backgroundSize: 'cover',
                    width: '100%',
                }} />
            <CardContent>
                <Typography color="textPrimary" gutterBottom variant="subtitle2">
                    You have completed all your shifts!
                </Typography>
                <Typography color="textSecondary" variant="body2">
                    Thank you so much for helping us out with this AnimeCon festival, and we hope
                    to see you again next year!
                </Typography>
            </CardContent>
        </Card>
    );
}
