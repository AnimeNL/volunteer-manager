// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import SearchOffOutlinedIcon from '@mui/icons-material/SearchOffOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { IconBadge } from './IconBadge';
import { Page } from './Page';
import { mixColor } from '../lib/scheduleStyles';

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
 * Selects a semantic icon matching the HTTP error status code.
 */
function renderStatusIcon(statusCode: ScheduleErrorCardProps['statusCode']): React.ReactNode {
    if (statusCode === 401 || statusCode === 403)
        return <LockOutlinedIcon fontSize="large" />;
    if (statusCode === 404)
        return <SearchOffOutlinedIcon fontSize="large" />;

    return <ErrorOutlineOutlinedIcon fontSize="large" />;
}

/**
 * Lightweight, `@lib/Environment`-free Material Design 3 error card shared by the `unauthorized`,
 * `forbidden`, `not-found`, and `error` boundaries in the schedule portal.
 */
export function ScheduleErrorCard(props: ScheduleErrorCardProps) {
    const isServerError = props.statusCode === 500;
    const tone = isServerError ? 'error' : 'warning';
    const haloColor = isServerError
        ? 'var(--mui-palette-error-main)'
        : 'var(--mui-palette-warning-main)';

    return (
        <Page>
            <Card>
                <CardContent sx={{ px: 3, py: 4.5 }}>
                    <Stack
                        spacing={1.75}
                        sx={{ alignItems: 'center', textAlign: 'center' }}
                        useFlexGap>
                        <Box
                            aria-hidden="true"
                            sx={{
                                alignItems: 'center',
                                bgcolor: mixColor(haloColor, 14),
                                borderRadius: '50%',
                                display: 'inline-flex',
                                height: 88,
                                justifyContent: 'center',
                                width: 88,
                            }}>
                            <IconBadge size="xl" tone={tone}>
                                {renderStatusIcon(props.statusCode)}
                            </IconBadge>
                        </Box>
                        <Chip color={tone} label={`Error ${props.statusCode}`} variant="tonal" />
                        <Stack spacing={0.5} sx={{ alignItems: 'center', maxWidth: 380 }}>
                            <Typography component="h1" variant="h6">
                                {props.title}
                            </Typography>
                            <Typography color="textSecondary" variant="body2">
                                {props.description}
                            </Typography>
                        </Stack>
                        <Stack
                            direction="row"
                            spacing={1.5}
                            sx={{ flexWrap: 'wrap', justifyContent: 'center', mt: 0.5 }}
                            useFlexGap>
                            { !!props.onRetry &&
                                <Button onClick={props.onRetry} variant="contained">
                                    Try again
                                </Button> }
                            <Button
                                color={props.onRetry ? 'secondary' : 'primary'}
                                LinkComponent={Link}
                                href="/"
                                variant="contained">
                                Return to the Volunteer Portal
                            </Button>
                        </Stack>
                    </Stack>
                </CardContent>
            </Card>
        </Page>
    );
}
