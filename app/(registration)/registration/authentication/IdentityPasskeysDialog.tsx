// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { useCallback, useEffect, useState, useTransition } from 'react';
import { startRegistration } from '@simplewebauthn/browser';

import AddCircleIcon from '@mui/icons-material/AddCircle';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import FingerprintIcon from '@mui/icons-material/Fingerprint';
import HighlightOffIcon from '@mui/icons-material/HighlightOff';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListItemSecondaryAction from '@mui/material/ListItemSecondaryAction';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';

import type { PasskeyListEntry } from '@lib/auth/actions';
import { parseUserAgent } from '@lib/UserAgent';

import { createPasskeyChallengeAction, deletePasskeyAction, listPasskeysAction,
    registerPasskeyAction } from '@lib/auth/actions';

type Passkeys = PasskeyListEntry[];

/**
 * Creates a friendly name for the passkey that's about to be created from the user's browser and
 * operating system, which they will generally not have too many of.
 */
function createFriendlyPasskeyName(): string | undefined {
    if (!globalThis.window?.navigator?.userAgent)
        return undefined;

    const { browser, os } = parseUserAgent(globalThis.window.navigator.userAgent);
    return `${browser ?? 'Unknown'} on ${os ?? 'a device'}`;
}

/**
 * Props accepted by the <IdentityPasskeysDialog> component.
 */
interface IdentityPasskeysDialogProps {
    /**
     * To be invoked when the form should be closed, e.g. by being cancelled.
     */
    onClose: () => void;
}

/**
 * The <IdentityPasskeysDialog> dialog enables the user to manage their passkeys and create a new
 * one for their current device, in case they don't have any yet.
 */
export function IdentityPasskeysDialog(props: IdentityPasskeysDialogProps) {
    const { onClose } = props;

    const [ counter, setCounter ] = useState<number>(0);
    const [ currentPassword, setCurrentPassword ] = useState<string>('');
    const [ error, setError ] = useState<string | undefined>();
    const [ success, setSuccess ] = useState<string | undefined>();

    const [ creationConfirmOpen, setCreationConfirmOpen ] = useState<boolean>(false);
    const [ creationLoading, startCreation ] = useTransition();

    const [ deletionCandidate, setDeletionCandidate ] = useState<number | undefined>();
    const [ deletionLoading, startDeletion ] = useTransition();

    const handleStartCreatePasskey = useCallback(() => {
        setDeletionCandidate(undefined);
        setCreationConfirmOpen(true);
        setCurrentPassword('');
        setError(undefined);
        setSuccess(undefined);
    }, [ /* no dependencies */ ]);

    const handleCancelCreatePasskey = useCallback(() => {
        setCreationConfirmOpen(false);
        setCurrentPassword('');
    }, [ /* no dependencies */ ]);

    function handleCreatePasskey() {
        if (!currentPassword) {
            setError('Please enter your current password.');
            return;
        }

        setError(undefined);
        setSuccess(undefined);
        startCreation(async () => {
            let challenge;
            try {
                challenge = await createPasskeyChallengeAction({ currentPassword });
            } catch (error: any) {
                setError(error.message);
                return;
            }

            if (!challenge.success || !challenge.options) {
                setError(challenge.error ?? 'Unable to create a passkey challenge');
                return;
            }

            let response;
            try {
                const registration = await startRegistration(challenge.options);
                response = await registerPasskeyAction({
                    name: createFriendlyPasskeyName(),
                    registration,
                });
            } catch (error: any) {
                setError(error.message);
                return;
            }

            if (!response.success) {
                setError(response.error ?? 'Unable to register the passkey');
                return;
            }

            setCounter(oldValue => oldValue + 1);
            setCreationConfirmOpen(false);
            setCurrentPassword('');
            setSuccess('The new passkey was successfully created!');
        });
    }

    const handleConfirmDeletePasskey = useCallback(async (passkeyId: number) => {
        setCreationConfirmOpen(false);
        setDeletionCandidate(passkeyId);
        setCurrentPassword('');
        setError(undefined);
        setSuccess(undefined);
    }, [ /* no dependencies */ ]);

    const handleCancelDeletePasskey = useCallback(() => {
        setDeletionCandidate(undefined);
        setCurrentPassword('');
    }, [ /* no dependencies */ ]);

    function handleDeletePasskey() {
        if (!deletionCandidate) {
            setError('We forgot which passkey you want to delete, sorry!');
            return;
        }
        if (!currentPassword) {
            setError('Please enter your current password.');
            return;
        }

        setError(undefined);
        setSuccess(undefined);
        startDeletion(async () => {
            let response;
            try {
                response = await deletePasskeyAction({
                    id: deletionCandidate,
                    currentPassword,
                });
            } catch (error: any) {
                setError(error.message);
                return;
            }

            if (!response.success) {
                setError(response.error ?? 'Unable to delete the passkey');
                return;
            }

            setCounter(oldValue => oldValue + 1);
            setDeletionCandidate(undefined);
            setCurrentPassword('');
            setSuccess('The passkey has been deleted from your account.');
        });
    }

    const [ passkeysLoading, setPasskeysLoading ] = useState<boolean>(false);
    const [ passkeys, setPasskeys ] = useState<Passkeys>();

    // biome-ignore lint/correctness/useExhaustiveDependencies: used for invalidation
    useEffect(() => {
        setPasskeysLoading(true);
        listPasskeysAction().then(response => {
            if (response.success)
                setPasskeys(response.passkeys);
            else
                setError(response.error ?? 'Unable to load your passkeys');
        }).catch(error => {
            setError(error.message);
        }).finally(() => setPasskeysLoading(false));
    }, [ counter ]);

    return (
        <>
            <DialogTitle>Manage passkeys</DialogTitle>
            <DialogContent>
                <DialogContentText>
                    Passkeys are a more convenient and safer alternative to passwords. You can have
                    multiple associated with your AnimeCon Volunteer account.
                </DialogContentText>
                <List disablePadding sx={{
                    mt: 1,
                    border: '1px solid transparent',
                    borderColor: 'divider',
                    borderRadius: '4px',
                }}>
                    { !!passkeysLoading &&
                        <ListItem divider sx={{ flexDirection: 'column' }}>
                            <Skeleton animation="wave" width="93%" height={10} />
                            <Skeleton animation="wave" width="81%" height={10} />
                            <Skeleton animation="wave" width="88%" height={10} />
                        </ListItem> }

                    { !passkeysLoading && (!passkeys?.length) &&
                        <ListItem divider sx={{ backgroundColor: 'action.hover' }}>
                            <ListItemText inset primary="You don't have any passkeys yet!" />
                        </ListItem> }

                    { !passkeysLoading && !!passkeys && passkeys.map((passkey, index) =>
                        <ListItem divider key={index}>
                            <ListItemIcon>
                                <FingerprintIcon />
                            </ListItemIcon>
                            <ListItemText primary={passkey.label} secondary={passkey.description} />
                            <ListItemSecondaryAction>
                                <Tooltip title="Delete this passkey">
                                    <IconButton onClick={
                                        () => handleConfirmDeletePasskey(passkey.id) }>
                                        <HighlightOffIcon color="error" />
                                    </IconButton>
                                </Tooltip>
                            </ListItemSecondaryAction>
                        </ListItem> )}

                    <ListItemButton onClick={handleStartCreatePasskey} disabled={!!creationLoading}>
                        <ListItemIcon>
                            <AddCircleIcon color="success" />
                        </ListItemIcon>
                        <ListItemText primary="Create a new passkey" />
                    </ListItemButton>
                </List>
                <Collapse in={creationConfirmOpen}>
                    <Alert severity="info" sx={{ mt: 2 }}>
                        <Stack spacing={1.5}>
                            <span>
                                Please confirm your current password to create a new passkey:
                            </span>
                            <TextField size="small" type="password" label="Current password"
                                       autoComplete="current-password" fullWidth
                                       value={currentPassword}
                                       onChange={event => setCurrentPassword(event.target.value)} />
                            <Stack direction="row" spacing={1}>
                                <Button variant="contained" size="small"
                                        onClick={handleCreatePasskey}
                                        loading={creationLoading}>
                                    Continue
                                </Button>
                                <Button size="small" onClick={handleCancelCreatePasskey}
                                        disabled={creationLoading}>
                                    Cancel
                                </Button>
                            </Stack>
                        </Stack>
                    </Alert>
                </Collapse>
                <Collapse in={!!deletionCandidate}>
                    <Alert severity="warning" sx={{ mt: 2 }}>
                        <Stack spacing={1.5}>
                            <span>
                                Are you sure that you want to delete Passkey #{deletionCandidate}?
                                Please confirm your current password:
                            </span>
                            <TextField size="small" type="password" label="Current password"
                                       autoComplete="current-password" fullWidth
                                       value={currentPassword}
                                       onChange={event => setCurrentPassword(event.target.value)} />
                            <Stack direction="row" spacing={1}>
                                <Button color="error" variant="contained" size="small"
                                        onClick={handleDeletePasskey}
                                        loading={deletionLoading}>
                                    Delete passkey
                                </Button>
                                <Button size="small" onClick={handleCancelDeletePasskey}
                                        disabled={deletionLoading}>
                                    Cancel
                                </Button>
                            </Stack>
                        </Stack>
                    </Alert>
                </Collapse>
                <Collapse in={!!success}>
                    <Alert severity="success" sx={{ mt: 2 }}>
                        {success}
                    </Alert>
                </Collapse>
                <Collapse in={!!error}>
                    <Alert severity="error" sx={{ mt: 2 }}>
                        {error}
                    </Alert>
                </Collapse>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} variant="contained">Close</Button>
            </DialogActions>
        </>
    );
}
