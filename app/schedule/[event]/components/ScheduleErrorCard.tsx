// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import MuiLink from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { Page } from './Page';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the <ScheduleErrorCard> component.
 */
interface ScheduleErrorCardProps {
    /**
     * Concise explanation of why the page could not be displayed.
     */
    description: string;

    /**
     * Optional retry callback displayed as a primary action button on recoverable errors.
     */
    onRetry?: () => void;

    /**
     * HTTP status code label (e.g. `401`, `403`, `404`, `500`).
     */
    statusCode: 401 | 403 | 404 | 500;

    /**
     * Primary heading shown on the card.
     */
    title: string;
}

/**
 * Lightweight, `@lib/Environment`-free error card shared by the `unauthorized`, `forbidden`, and
 * `not-found` boundaries in the schedule portal.
 */
export function ScheduleErrorCard(props: ScheduleErrorCardProps) {
    return (
        <Page>
            <Card>
                <CardContent>
                    <Stack spacing={1}>
                        <Typography variant="body2" color="textSecondary">
                            Error {props.statusCode}
                        </Typography>
                        <Typography component="h1" variant="h5">
                            {props.title}
                        </Typography>
                        <Typography variant="body2" color="textSecondary">
                            {props.description}
                        </Typography>
                        { !!props.onRetry &&
                            <Button variant="contained" disableElevation onClick={props.onRetry}
                                sx={{
                                    alignSelf: 'flex-start',
                                    borderRadius: kPillBorderRadius,
                                    fontWeight: 600,
                                    mt: 1,
                                    textTransform: 'none',
                                }}>
                                Try again
                            </Button> }
                        <Typography variant="body2" sx={{ pt: 1 }}>
                            <MuiLink component={Link} href="/" color="inherit">
                                Return to the Volunteer Portal
                            </MuiLink>
                        </Typography>
                    </Stack>
                </CardContent>
            </Card>
        </Page>
    );
}
