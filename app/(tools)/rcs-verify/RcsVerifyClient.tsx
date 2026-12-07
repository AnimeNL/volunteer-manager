// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useCallback, useState } from 'react';

import { default as MuiLink } from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import NotificationsOffIcon from '@mui/icons-material/NotificationsOff';
import Paper from '@mui/material/Paper';
import SendIcon from '@mui/icons-material/Send';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { sendRcsVerificationMessage, verifyAccessCode } from './RcsVerifyActions';

/**
 * Static SVG logo URL rendered in the RCS verification header.
 */
const kLogoUrl = '/images/logo.svg?' + new URLSearchParams([
    [ 'color', /* AnimeCon blue= */ '#06213b' ],
    [ 'title', 'Volunteering Teams' ],
]);

/**
 * Interactive 3-step workflow for carrier RCS registration verification:
 *
 *   (1) Enter the verification code to confirm access.
 *   (2) Enter a phone number to opt in (sends "communication/rcs/opt-in").
 *   (3) Once opted in, send a reminder ("communication/rcs/example") or opt out
 *       ("communication/rcs/opt-out").
 */
export function RcsVerifyClient() {
    const [ verificationCode, setVerificationCode ] = useState<string>('');
    const [ verified, setVerified ] = useState<boolean>(false);

    const [ phoneNumber, setPhoneNumber ] = useState<string>('');
    const [ optedIn, setOptedIn ] = useState<boolean>(false);

    const [ pendingAction, setPendingAction ] = useState<string | undefined>();
    const [ error, setError ] = useState<string | undefined>();
    const [ statusMessage, setStatusMessage ] = useState<string | undefined>();

    const handleVerifySubmit = useCallback(async (event: React.FormEvent) => {
        event.preventDefault();
        setError(undefined);
        setStatusMessage(undefined);
        setPendingAction('verify');

        try {
            const response = await verifyAccessCode({ code: verificationCode });
            if (response.success) {
                setVerified(true);
            } else {
                setError(response.error ?? 'Unable to verify access code.');
            }
        } catch (err: any) {
            setError(err?.message ?? 'Unable to verify access code.');
        } finally {
            setPendingAction(undefined);
        }
    }, [ verificationCode ]);

    const handleOptInSubmit = useCallback(async (event: React.FormEvent) => {
        event.preventDefault();
        setError(undefined);
        setStatusMessage(undefined);
        setPendingAction('opt-in');

        try {
            const response = await sendRcsVerificationMessage({
                code: verificationCode,
                phoneNumber,
                action: 'opt-in',
            });

            if (response.success) {
                setOptedIn(true);
                setStatusMessage(`Opt-in confirmation message sent to ${phoneNumber.trim()}.`);
            } else {
                setError(response.error ?? 'Unable to send opt-in message.');
            }
        } catch (err: any) {
            setError(err?.message ?? 'Unable to send opt-in message.');
        } finally {
            setPendingAction(undefined);
        }
    }, [ phoneNumber, verificationCode ]);

    const handleSendReminder = useCallback(async () => {
        setError(undefined);
        setStatusMessage(undefined);
        setPendingAction('example');

        try {
            const response = await sendRcsVerificationMessage({
                code: verificationCode,
                phoneNumber,
                action: 'example',
            });

            if (response.success) {
                setStatusMessage(`Reminder message sent to ${phoneNumber.trim()}.`);
            } else {
                setError(response.error ?? 'Unable to send reminder message.');
            }
        } catch (err: any) {
            setError(err?.message ?? 'Unable to send reminder message.');
        } finally {
            setPendingAction(undefined);
        }
    }, [ phoneNumber, verificationCode ]);

    const handleOptOut = useCallback(async () => {
        setError(undefined);
        setStatusMessage(undefined);
        setPendingAction('opt-out');

        try {
            const response = await sendRcsVerificationMessage({
                code: verificationCode,
                phoneNumber,
                action: 'opt-out',
            });

            if (response.success) {
                setOptedIn(false);
                setStatusMessage(`Opt-out confirmation message sent to ${phoneNumber.trim()}.`);
            } else {
                setError(response.error ?? 'Unable to send opt-out message.');
            }
        } catch (err: any) {
            setError(err?.message ?? 'Unable to send opt-out message.');
        } finally {
            setPendingAction(undefined);
        }
    }, [ phoneNumber, verificationCode ]);

    const isBusy = pendingAction !== undefined;

    return (
        <Stack direction="column" sx={{
            alignItems: 'center',
            justifyContent: 'center',
            p: 2,
            minHeight: '100vh',
            backgroundColor: theme =>
                theme.palette.mode === 'light' ? theme.palette.grey[100] : theme.palette.grey[800],
        }}>
            <Stack direction="column" spacing={2} sx={{
                alignItems: 'stretch',
                justifyContent: 'center',
                width: '100%',
                maxWidth: 480,
            }}>
                <Box component="header" sx={{ alignSelf: 'center' }}>
                    <Link href="/" style={{ display: 'inline-block' }}>
                        <Box component="object"
                             type="image/svg+xml"
                             aria-label="Volunteering Teams"
                             data={kLogoUrl}
                             sx={{
                                 cursor: 'pointer',
                                 pointerEvents: 'none',
                                 width: 256,
                                 maxWidth: '40vw',
                             }} />
                    </Link>
                </Box>

                <Collapse in={!!error} unmountOnExit>
                    <Alert elevation={1} severity="error">
                        {error}
                    </Alert>
                </Collapse>

                <Collapse in={!!statusMessage} unmountOnExit>
                    <Alert elevation={1} severity="success">
                        {statusMessage}
                    </Alert>
                </Collapse>

                { !verified &&
                    <Paper component="form" onSubmit={handleVerifySubmit} sx={{ p: 3 }}>
                        <Stack direction="column" spacing={2}>
                            <Typography variant="h6">
                                RCS Carrier Verification
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Enter the verification code provided for RCS registration testing to
                                continue.
                            </Typography>
                            <TextField label="Verification code"
                                       value={verificationCode}
                                       onChange={event => setVerificationCode(event.target.value)}
                                       disabled={isBusy}
                                       required
                                       fullWidth
                                       autoFocus
                                       size="small" />
                            <Button type="submit"
                                    variant="contained"
                                    loading={pendingAction === 'verify'}
                                    disabled={isBusy}
                                    startIcon={ <LockOpenIcon /> }>
                                Confirm access
                            </Button>
                        </Stack>
                    </Paper> }

                { verified && !optedIn &&
                    <Paper component="form" onSubmit={handleOptInSubmit} sx={{ p: 3 }}>
                        <Stack direction="column" spacing={2}>
                            <Typography variant="h6">
                                Opt in to RCS notifications
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Enter your mobile phone number to opt in to volunteer shift
                                reminders and receive an opt-in confirmation message.
                            </Typography>
                            <TextField label="Phone number"
                                       type="tel"
                                       placeholder="+31612345678"
                                       helperText="Use international format including country code."
                                       value={phoneNumber}
                                       onChange={event => setPhoneNumber(event.target.value)}
                                       disabled={isBusy}
                                       required
                                       fullWidth
                                       autoFocus
                                       size="small" />
                            <Button type="submit"
                                    variant="contained"
                                    loading={pendingAction === 'opt-in'}
                                    disabled={isBusy}
                                    startIcon={ <NotificationsActiveIcon /> }>
                                Opt-in
                            </Button>
                        </Stack>
                    </Paper> }

                { verified && optedIn &&
                    <Paper sx={{ p: 3 }}>
                        <Stack direction="column" spacing={2}>
                            <Typography variant="h6">
                                RCS notifications active
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Phone number <strong>{phoneNumber.trim()}</strong> is currently
                                opted in to receive volunteer shift reminders.
                            </Typography>
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                                <Button variant="contained"
                                        fullWidth
                                        loading={pendingAction === 'example'}
                                        disabled={isBusy}
                                        onClick={handleSendReminder}
                                        startIcon={ <SendIcon /> }>
                                    Send reminder
                                </Button>
                                <Button variant="outlined"
                                        color="error"
                                        fullWidth
                                        loading={pendingAction === 'opt-out'}
                                        disabled={isBusy}
                                        onClick={handleOptOut}
                                        startIcon={ <NotificationsOffIcon /> }>
                                    Opt-out
                                </Button>
                            </Stack>
                        </Stack>
                    </Paper> }

                <Typography variant="body2"
                            sx={{ p: 1, textAlign: 'center', color: 'text.primary' }}>
                    RCS Verification —{' '}
                    <MuiLink component={Link} href="/privacy">
                        Privacy Policy
                    </MuiLink> —{' '}
                    <MuiLink component={Link} href="mailto:crew@animecon.nl">
                        crew@animecon.nl
                    </MuiLink>
                </Typography>
            </Stack>
        </Stack>
    );
}
