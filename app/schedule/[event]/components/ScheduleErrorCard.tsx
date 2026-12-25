// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import SearchOffOutlinedIcon from '@mui/icons-material/SearchOffOutlined';
import Stack from '@mui/material/Stack';

import { EmptyStateCard } from './EmptyStateCard';
import { Page } from './Page';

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
     * When true, renders the card directly without wrapping it in `<Page>` (used outside
     * `[event]` layout scope).
     */
    standalone?: boolean;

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
    const tone = props.statusCode === 500 ? 'error' : 'warning';

    const card = (
        <EmptyStateCard
            action={
                <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ flexWrap: 'wrap', justifyContent: 'center' }}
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
            }
            badge={ <Chip color={tone} label={`Error ${props.statusCode}`} variant="tonal" /> }
            description={props.description}
            icon={renderStatusIcon(props.statusCode)}
            title={props.title}
            titleComponent="h1"
            titleVariant="h6"
            tone={tone} />
    );

    return props.standalone ? card : <Page>{card}</Page>;
}
