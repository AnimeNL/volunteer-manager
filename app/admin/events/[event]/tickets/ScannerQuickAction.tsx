// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import React, { useRef, useState } from 'react';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import LoginIcon from '@mui/icons-material/Login';
import LogoutIcon from '@mui/icons-material/Logout';
import Paper from '@mui/material/Paper';
import QrCodeScannerOutlinedIcon from '@mui/icons-material/QrCodeScannerOutlined';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';

import type { SerialisedScanAction } from './TicketActions';
import type { ServerAction, ServerActionResult } from '@lib/serverAction';
import { LocalDateTime } from '@app/admin/components/LocalDateTime';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { useIsMobile } from '@app/admin/lib/useIsMobile';

/**
 * Metadata describing how each scan action type is labelled and styled.
 */
const kScanActionMeta = {
    check: {
        color: 'info' as const,
        icon: <VisibilityOutlinedIcon fontSize="small" />,
        label: 'Checked',
    },
    scan: {
        color: 'success' as const,
        icon: <LoginIcon fontSize="small" />,
        label: 'Scanned in',
    },
    unscan: {
        color: 'warning' as const,
        icon: <LogoutIcon fontSize="small" />,
        label: 'Scanned out',
    },
} as const;

/**
 * Props accepted by the <ScannerQuickAction> component.
 */
interface ScannerQuickActionProps {
    /**
     * Name of the ticket holder shown in the dialog subtitle.
     */
    holderName: string;

    /**
     * Server Action invoked to fetch the ticket’s known scan actions.
     */
    listActions: () => Promise<ServerActionResult>;

    /**
     * Server Action invoked to scan the ticket in or out. When omitted, the scan buttons are
     * disabled and a notice explains why based on `scanDisabledReason`.
     */
    scanAction?: ServerAction<{ direction: 'in' | 'out' }>;

    /**
     * Reason why scanning in or out is disabled when `scanAction` is omitted.
     * @default "read-only"
     */
    scanDisabledReason?: 'no-scanner' | 'read-only';

    /**
     * Formatted ticket identifier displayed in the dialog subtitle.
     */
    ticketLabel: string;
}

/**
 * Feedback message displayed inline after a manual scan in or scan out attempt.
 */
interface ScanFeedback {
    /**
     * Alert severity reflecting whether the scan succeeded.
     */
    severity: 'error' | 'success';

    /**
     * Human-readable outcome message.
     */
    message: string;
}

/**
 * Quick action button that opens the Scanner dialog displaying a ticket’s current scan status,
 * known scan actions, and controls to scan the ticket in or out.
 */
export function ScannerQuickAction(props: ScannerQuickActionProps) {
    const {
        holderName,
        listActions,
        scanAction,
        scanDisabledReason = 'read-only',
        ticketLabel,
    } = props;

    const [ actions, setActions ] = useState<SerialisedScanAction[] | undefined>();
    const [ feedback, setFeedback ] = useState<ScanFeedback | undefined>();
    const [ loadError, setLoadError ] = useState<string | undefined>();
    const [ loading, setLoading ] = useState<boolean>(false);
    const [ open, setOpen ] = useState<boolean>(false);
    const [ pendingDirection, setPendingDirection ] = useState<'in' | 'out' | undefined>();

    const isMobile = useIsMobile();
    const sessionRef = useRef<number>(0);

    const handleClose = () => {
        sessionRef.current += 1;
        setOpen(false);
    };

    const handleOpen = async () => {
        const sessionId = ++sessionRef.current;
        setActions(undefined);
        setFeedback(undefined);
        setLoadError(undefined);
        setLoading(true);
        setPendingDirection(undefined);
        setOpen(true);

        try {
            const result = await listActions();
            if (sessionRef.current !== sessionId)
                return;

            if (result.success && Array.isArray(result.actions)) {
                setActions(result.actions as SerialisedScanAction[]);
            } else {
                setLoadError(
                    !result.success && result.error
                        ? result.error
                        : 'Unable to load scan history from the ticketing provider.',
                );
            }
        } catch {
            if (sessionRef.current !== sessionId)
                return;

            setLoadError('Unable to load scan history from the ticketing provider.');
        } finally {
            if (sessionRef.current === sessionId)
                setLoading(false);
        }
    };

    const handleScan = async (direction: 'in' | 'out') => {
        if (!scanAction || !!pendingDirection)
            return;

        const sessionId = sessionRef.current;
        setFeedback(undefined);
        setPendingDirection(direction);

        try {
            const result = await scanAction({ direction });
            if (sessionRef.current !== sessionId)
                return;

            if (!result.success) {
                setFeedback({
                    severity: 'error',
                    message:
                        result.error ?? `Unable to scan this ticket ${direction} at this time.`,
                });
                return;
            }

            if (Array.isArray(result.actions)) {
                setActions(result.actions as SerialisedScanAction[]);
                setLoadError(undefined);
            } else {
                const refreshed = await listActions();
                if (sessionRef.current === sessionId && refreshed.success &&
                        Array.isArray(refreshed.actions))
                {
                    setActions(refreshed.actions as SerialisedScanAction[]);
                    setLoadError(undefined);
                }
            }

            setFeedback({
                severity: 'success',
                message: direction === 'in'
                    ? 'Ticket scanned in successfully.'
                    : 'Ticket scanned out successfully.',
            });
        } catch {
            if (sessionRef.current !== sessionId)
                return;

            setFeedback({
                severity: 'error',
                message: `Unable to scan this ticket ${direction} at this time.`,
            });
        } finally {
            if (sessionRef.current === sessionId)
                setPendingDirection(undefined);
        }
    };

    const canScan = !!scanAction;
    const actionCount = actions?.length ?? 0;

    return (
        <>
            <Button startIcon={ <QrCodeScannerOutlinedIcon /> } size="small" variant="outlined"
                    color="inherit" onClick={handleOpen}>
                Scanner
            </Button>
            <ResponsiveDialog
                open={open}
                onClose={handleClose}
                maxWidth="sm"
                title={
                    <Box>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <QrCodeScannerOutlinedIcon color="primary" fontSize="small" />
                            <Box component="span">Scanner</Box>
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                            {holderName} &middot; Ticket {ticketLabel}
                        </Typography>
                    </Box>
                }>
                { loading && <Skeleton variant="rounded" height={42} /> }
                { (!loading && !loadError && !!actions) &&
                    <ScannerStatusBanner actions={actions} /> }
                { !canScan &&
                    <Alert severity={scanDisabledReason === 'no-scanner' ? 'info' : 'warning'}
                           variant="outlined">
                        { scanDisabledReason === 'no-scanner' &&
                            'No scanner is configured for this event. Configure one in Ticketing ' +
                            'settings to scan tickets in or out.' }
                        { scanDisabledReason === 'read-only' &&
                            'You have read-only ticket access. Scan in and scan out actions are ' +
                            'disabled.' }
                    </Alert> }
                { !!feedback &&
                    <Alert severity={feedback.severity} variant="outlined">
                        {feedback.message}
                    </Alert> }
                <Grid container spacing={1.5}>
                    <Grid size={{ xs: 6 }}>
                        <Button
                            fullWidth
                            variant="contained"
                            color="success"
                            disabled={!canScan || !!pendingDirection}
                            startIcon={
                                pendingDirection === 'in'
                                    ? <CircularProgress size={16} color="inherit" />
                                    : <LoginIcon />
                            }
                            onClick={ () => handleScan('in') }>
                            Scan in
                        </Button>
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                        <Button
                            fullWidth
                            variant="outlined"
                            color="warning"
                            disabled={!canScan || !!pendingDirection}
                            startIcon={
                                pendingDirection === 'out'
                                    ? <CircularProgress size={16} color="inherit" />
                                    : <LogoutIcon />
                            }
                            onClick={ () => handleScan('out') }>
                            Scan out
                        </Button>
                    </Grid>
                </Grid>
                <Stack spacing={1} sx={{ pt: 0.5 }}>
                    <Stack direction="row"
                           sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography variant="subtitle2" color="text.secondary">
                            Scan history
                        </Typography>
                        { (!loading && !loadError && actionCount > 0) &&
                            <Typography variant="caption" color="text.secondary">
                                {actionCount} {actionCount === 1 ? 'action' : 'actions'}
                            </Typography> }
                    </Stack>
                    <ScannerHistory
                        actions={actions}
                        isMobile={isMobile}
                        loadError={loadError}
                        loading={loading} />
                </Stack>
            </ResponsiveDialog>
        </>
    );
}

/**
 * Props accepted by the <ScannerStatusBanner> component.
 */
interface ScannerStatusBannerProps {
    /**
     * Known scan actions sorted newest-first.
     */
    actions: SerialisedScanAction[];
}

/**
 * Displays the ticket’s current scan status derived from the most recent `scan` or `unscan`
 * entry.
 */
function ScannerStatusBanner(props: ScannerStatusBannerProps) {
    const latestToggle = props.actions.find(
        entry => entry.action === 'scan' || entry.action === 'unscan');

    if (!latestToggle) {
        return (
            <Alert severity="info" variant="outlined">
                <strong>Not scanned yet</strong>
            </Alert>
        );
    }

    const isScannedIn = latestToggle.action === 'scan';
    return (
        <Alert severity={isScannedIn ? 'success' : 'warning'} variant="outlined">
            <strong>{ isScannedIn ? 'Currently scanned in' : 'Currently scanned out' }</strong>
            {' \u00b7 since '}
            <LocalDateTime dateTime={latestToggle.createdAt} fixedWidth
                           format="YYYY-MM-DD HH:mm:ss" />
        </Alert>
    );
}

/**
 * Props accepted by the <ScannerHistory> component.
 */
interface ScannerHistoryProps {
    /**
     * Known scan actions sorted newest-first, when loaded.
     */
    actions?: SerialisedScanAction[];

    /**
     * Whether to render the compact stacked mobile layout instead of a table.
     */
    isMobile: boolean;

    /**
     * Error message shown when scan actions could not be retrieved.
     */
    loadError?: string;

    /**
     * Whether scan actions are currently being loaded.
     */
    loading: boolean;
}

/**
 * Renders the ticket’s scan action history across loading, error, empty, mobile, and desktop
 * states.
 */
function ScannerHistory(props: ScannerHistoryProps) {
    const { actions, isMobile, loadError, loading } = props;

    if (loading) {
        return (
            <Stack spacing={1.25} sx={{ py: 0.5 }}>
                <Skeleton variant="rounded" height={34} />
                <Skeleton variant="rounded" height={34} />
                <Skeleton variant="rounded" height={34} />
            </Stack>
        );
    }

    if (loadError) {
        return (
            <Alert severity="error" variant="outlined">
                {loadError}
            </Alert>
        );
    }

    if (!actions?.length) {
        return (
            <Alert severity="info" variant="outlined">
                No scan actions have been recorded for this ticket yet.
            </Alert>
        );
    }

    if (isMobile) {
        return (
            <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
                { actions.map((entry, index) => {
                    const meta = kScanActionMeta[entry.action];
                    const delayed = entry.submittedAt !== entry.createdAt;
                    return (
                        <React.Fragment key={`${entry.action}-${entry.createdAt}-${index}`}>
                            { index > 0 && <Divider /> }
                            <Stack spacing={0.5} sx={{ px: 1.5, py: 1.25 }}>
                                <Stack direction="row" spacing={1}
                                       sx={{
                                           alignItems: 'center',
                                           justifyContent: 'space-between',
                                       }}>
                                    <Chip size="small" variant="outlined" color={meta.color}
                                          icon={meta.icon} label={meta.label} />
                                    <Typography variant="caption" color="text.secondary">
                                        <LocalDateTime dateTime={entry.createdAt} fixedWidth
                                                       format="YYYY-MM-DD HH:mm:ss" />
                                    </Typography>
                                </Stack>
                                { delayed &&
                                    <Typography variant="caption" color="text.secondary"
                                                sx={{ pl: 0.25 }}>
                                        {'Submitted: '}
                                        <LocalDateTime dateTime={entry.submittedAt} fixedWidth
                                                       format="YYYY-MM-DD HH:mm:ss" />
                                    </Typography> }
                            </Stack>
                        </React.Fragment>
                    );
                }) }
            </Paper>
        );
    }

    return (
        <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
            <Table size="small">
                <TableHead>
                    <TableRow sx={{ bgcolor: 'action.hover' }}>
                        <TableCell>Action</TableCell>
                        <TableCell>Submitted</TableCell>
                        <TableCell>Recorded</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    { actions.map((entry, index) => {
                        const meta = kScanActionMeta[entry.action];
                        const delayed = entry.submittedAt !== entry.createdAt;
                        return (
                            <TableRow key={`${entry.action}-${entry.createdAt}-${index}`}
                                      sx={{ '&:last-child td': { borderBottom: 0 } }}>
                                <TableCell>
                                    <Chip size="small" variant="outlined" color={meta.color}
                                          label={meta.label} />
                                </TableCell>
                                <TableCell>
                                    <Typography
                                        variant="body2"
                                        color={delayed ? 'text.primary' : 'text.secondary'}
                                        sx={{ fontWeight: delayed ? 500 : 400 }}>
                                        <LocalDateTime dateTime={entry.submittedAt} fixedWidth
                                                       format="HH:mm:ss" />
                                    </Typography>
                                </TableCell>
                                <TableCell>
                                    <Typography variant="body2" color="text.secondary">
                                        <LocalDateTime dateTime={entry.createdAt} fixedWidth
                                                       format="YYYY-MM-DD HH:mm:ss" />
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        );
                    }) }
                </TableBody>
            </Table>
        </Paper>
    );
}
