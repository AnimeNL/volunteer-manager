// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState, useTransition } from 'react';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import LoginIcon from '@mui/icons-material/Login';
import LogoutIcon from '@mui/icons-material/Logout';
import Paper from '@mui/material/Paper';
import QrCodeScannerOutlinedIcon from '@mui/icons-material/QrCodeScannerOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';

import type { SerialisedTicketScanState } from './TicketScanSnapshot';
import type { ServerAction } from '@lib/serverAction';
import { LocalDateTime } from '@app/admin/components/LocalDateTime';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { SectionLoading } from '@app/admin/components/SectionLoading';

/**
 * Presentation metadata for each recorded scan action type.
 */
const kScanActionMeta = {
    check: {
        color: 'info.main',
        icon: <VisibilityOutlinedIcon fontSize="small" />,
        label: 'Checked',
    },
    scan: {
        color: 'success.main',
        icon: <LoginIcon fontSize="small" />,
        label: 'Scanned in',
    },
    unscan: {
        color: 'warning.main',
        icon: <LogoutIcon fontSize="small" />,
        label: 'Scanned out',
    },
} as const;

/**
 * Presentation metadata for the ticket’s current presence status.
 */
const kStatusMeta = {
    in: {
        dotColor: 'success.main',
        label: 'Scanned in',
    },
    out: {
        dotColor: 'warning.main',
        label: 'Scanned out',
    },
    unscanned: {
        dotColor: 'text.disabled',
        label: 'Not scanned yet',
    },
} as const;

/**
 * Props accepted by `<TicketScannerDialog>`.
 */
interface TicketScannerDialogProps {
    /**
     * Reason why scanning in or out is disabled when `scanAction` is omitted.
     */
    disabledReason?: 'no-scanner' | 'read-only';

    /**
     * Server Action invoked on demand to load or force-refresh the ticket’s scan state.
     */
    fetchAction: ServerAction<{ refresh?: boolean }>;

    /**
     * Server Action invoked to scan the ticket in or out, when permitted and configured.
     */
    scanAction?: ServerAction<{ direction: 'in' | 'out' }>;
}

/**
 * Quick action button and responsive dialog displaying a ticket’s current scan status, scan
 * history, and contextual scan-in / scan-out controls.
 */
export function TicketScannerDialog(props: TicketScannerDialogProps) {
    const { disabledReason, fetchAction, scanAction } = props;

    const [ error, setError ] = useState<string | undefined>();
    const [ open, setOpen ] = useState<boolean>(false);
    const [ state, setState ] = useState<SerialisedTicketScanState | undefined>();
    const [ pending, startTransition ] = useTransition();

    const loadState = (refresh: boolean) => {
        setError(undefined);
        startTransition(async () => {
            const result = await fetchAction({ refresh });
            if (!result.success || !result.state) {
                setError(
                    !result.success && result.error
                        ? result.error
                        : 'Unable to load scan history at this time.');
                return;
            }

            setState(result.state as SerialisedTicketScanState);
        });
    };

    const handleOpen = () => {
        setOpen(true);
        loadState(/* refresh= */ false);
    };

    const handleClose = () => {
        setOpen(false);
    };

    const handleRefresh = () => {
        loadState(/* refresh= */ true);
    };

    const handleScan = (direction: 'in' | 'out') => {
        if (!scanAction)
            return;

        setError(undefined);
        startTransition(async () => {
            const result = await scanAction({ direction });
            if (!result.success) {
                setError(result.error ?? `Unable to scan this ticket ${direction} at this time.`);
                return;
            }

            if (result.state) {
                setState(result.state as SerialisedTicketScanState);
            } else {
                setError(
                    'Ticket scanned, but scan history could not be refreshed. Use Refresh to try ' +
                    'again.');
            }
        });
    };

    const statusMeta = state ? kStatusMeta[state.status] : undefined;
    const disabledLabel = disabledReason === 'no-scanner' ? 'No scanner' : 'Read-only';
    const nextDirection = state?.nextDirection;

    return (
        <>
            <Button startIcon={ <QrCodeScannerOutlinedIcon /> } size="small" variant="outlined"
                    color="inherit" onClick={handleOpen}>
                Scanner
            </Button>
            <ResponsiveDialog
                open={open}
                onClose={handleClose}
                maxWidth="xs"
                title={
                    <Stack direction="row"
                           sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                        <span>Ticket scanner</span>
                        <Button size="small" startIcon={ <RefreshIcon /> } loading={pending}
                                onClick={handleRefresh}>
                            Refresh
                        </Button>
                    </Stack>
                }
                additionalButtons={
                    !!scanAction && !!nextDirection && (
                        <Button
                            variant="contained"
                            color={nextDirection === 'in' ? 'primary' : 'warning'}
                            size="small"
                            loading={pending}
                            startIcon={
                                nextDirection === 'in' ? <LoginIcon /> : <LogoutIcon />
                            }
                            onClick={ () => handleScan(nextDirection) }>
                            { nextDirection === 'in' ? 'Scan in' : 'Scan out' }
                        </Button>
                    )
                }>
                { (!state && pending) && <SectionLoading disablePadding /> }
                { !!state && !!statusMeta &&
                    <Paper variant="outlined"
                           sx={{
                               px: 1.75,
                               py: 1.25,
                               bgcolor: 'action.hover',
                               display: 'flex',
                               alignItems: 'center',
                               justifyContent: 'space-between',
                               gap: 1.5,
                           }}>
                        <Box sx={{ minWidth: 0 }}>
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                <Box sx={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: '50%',
                                    bgcolor: statusMeta.dotColor,
                                    flexShrink: 0,
                                }} />
                                <Typography variant="subtitle2">
                                    {statusMeta.label}
                                </Typography>
                            </Stack>
                            { !!state.statusChangedAt &&
                                <Typography variant="caption" color="text.secondary"
                                            sx={{ display: 'block', pl: 2 }}>
                                    {'Since '}
                                    <LocalDateTime dateTime={state.statusChangedAt} fixedWidth
                                                   format="YYYY-MM-DD HH:mm:ss" />
                                </Typography> }
                            { !state.statusChangedAt &&
                                <Typography variant="caption" color="text.secondary"
                                            sx={{ display: 'block', pl: 2 }}>
                                    No scan activity recorded for this ticket yet.
                                </Typography> }
                        </Box>
                        { !scanAction &&
                            <Chip size="small" variant="outlined" label={disabledLabel} /> }
                    </Paper> }
                { !!error &&
                    <Alert severity="error" variant="outlined">
                        {error}
                    </Alert> }
                { !!state && state.entries.length > 0 &&
                    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
                        <List dense disablePadding>
                            { state.entries.map((entry, index) => {
                                const meta = kScanActionMeta[entry.action];
                                return (
                                    <ListItem
                                        key={`${entry.action}-${entry.createdAt}-${index}`}
                                        divider={index < state.entries.length - 1}
                                        sx={{
                                            px: 1.75,
                                            py: 1,
                                            display: 'flex',
                                            flexWrap: 'wrap',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 0.75,
                                        }}>
                                        <Stack direction="row" spacing={1}
                                               sx={{ alignItems: 'center' }}>
                                            <Box sx={{
                                                color: meta.color,
                                                display: 'flex',
                                                alignItems: 'center',
                                            }}>
                                                {meta.icon}
                                            </Box>
                                            <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                                {meta.label}
                                            </Typography>
                                        </Stack>
                                        <Box sx={{ textAlign: 'right' }}>
                                            <Typography variant="caption" color="text.secondary"
                                                        sx={{ display: 'block' }}>
                                                <LocalDateTime dateTime={entry.createdAt} fixedWidth
                                                               format="YYYY-MM-DD HH:mm:ss" />
                                            </Typography>
                                            { !!entry.delayedSubmittedAt &&
                                                <Typography variant="caption" color="text.secondary"
                                                            sx={{ display: 'block' }}>
                                                    {'Offline scan: '}
                                                    <LocalDateTime
                                                        dateTime={entry.delayedSubmittedAt}
                                                        fixedWidth format="HH:mm:ss" />
                                                </Typography> }
                                        </Box>
                                    </ListItem>
                                );
                            }) }
                        </List>
                    </Paper> }
            </ResponsiveDialog>
        </>
    );
}
