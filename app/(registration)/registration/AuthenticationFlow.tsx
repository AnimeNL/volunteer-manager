// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';

import type { SxProps } from '@mui/system';
import type { Theme } from '@mui/material/styles';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import Dialog from '@mui/material/Dialog';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';

import type { User } from '@lib/auth';
import { clearOfflineScheduleCache } from '@app/schedule/[event]/layout/ScheduleOfflineSync';
import { dayjs } from '@lib/DateTime';

import { ActivationReminderDialog } from './authentication/ActivationReminderDialog';
import { IdentityDialog } from './authentication/IdentityDialog';
import { IdentityAccountDialog } from './authentication/IdentityAccountDialog';
import { IdentityPasskeysDialog } from './authentication/IdentityPasskeysDialog';
import { IdentityPasswordDialog } from './authentication/IdentityPasswordDialog';
import { LoginPasswordDialog } from './authentication/LoginPasswordDialog';
import { LoginPasswordUpdateDialog } from './authentication/LoginPasswordUpdateDialog';
import { LostPasswordCompleteDialog } from './authentication/LostPasswordCompleteDialog';
import { LostPasswordDialog } from './authentication/LostPasswordDialog';
import { LostPasswordResetDialog } from './authentication/LostPasswordResetDialog';
import { RegisterDialog, type PartialRegistrationRequest } from './authentication/RegisterDialog';
import { RegisterCompleteDialog } from './authentication/RegisterCompleteDialog';
import { RegisterConfirmDialog } from './authentication/RegisterConfirmDialog';
import { UsernameDialog } from './authentication/UsernameDialog';
import { validatePassword } from './authentication/PasswordField';

import { changePasswordAction, completePasswordResetAction, confirmIdentityAction, registerAction,
    requestPasswordResetAction, signInPasskeyAction, signInPasswordAction,
    signInPasswordUpdateAction, signOutAction } from '@lib/auth/actions';

/**
 * Styles used by the various components that make up the authentication flow.
 */
const kStyles: { [key: string]: SxProps<Theme> } = {
    root: {
        '& .MuiDialogActions-spacing': {
            padding: 2,
            paddingRight: 3,  // for alignment with the input fields...
            paddingTop: 0,
        },
    },
};

/**
 * Progress in the authentication flow, influenced by the user's actions.
 */
type AuthenticationFlowState =
    // (1) Default state: The user has to enter their username.
    'username' |

    // (2a) There exists a user with the given username, but no passkey credentials.
    'login-password' | 'login-password-update' |

    // (2b) There exists a user with the given username, but the user has lost their credentials.
    'lost-password' | 'lost-password-reset' | 'lost-password-complete' |

    // (2c) There exists a user with the given username, but the account has not been activated yet.
    'activation-reminder' |

    // (2d) There does not exist a user with the given username.
    'register' | 'register-confirm' | 'register-complete' |

    // (3) The user is signed in to their account already, & can manage their account and sign out.
    'identity' | 'identity-account' | 'identity-passkeys' | 'identity-password';

/**
 * Props accepted by the <AuthenticationFlow> component.
 */
export interface AuthenticationFlowProps {
    /**
     * Callback that will be invoked when the authorization flow should be closed.
     */
    onClose: () => void;

    /**
     * Whether the authorization flow should be opened.
     */
    open?: boolean;

    /**
     * The password reset request for which the authentication flow should continue. Normally
     * injected in the page through URL parameters, but we really don't care.
     */
    passwordResetRequest?: string;

    /**
     * Optional URL to which the user should be redirected after they have created and confirmed an
     * account. Confirmation often happens in a new tab, where we want to continue the flow.
     */
    registrationRedirectUrl?: string;

    /**
     * The registration request for which the authentication flow should continue. Normally injected
     * in the page through URL parameters, but we don't really care here either.
     */
    registrationRequest?: string;

    /**
     * Information about the signed in user, when they already are signed in to an account.
     */
    user?: User;
}

/**
 * The <AuthenticationFlow> component provides an inline, modal-dialog based flow that allows users
 * to identify themselves in the volunteer manager. This is a complex component that supports about
 * a dozen states:
 *
 * - Identification using access codes, followed by a forced password reset,
 * - Identification using passkeys,
 * - Identification using passwords,
 * - Recovery of lost passwords, including a password reset,
 * - Registration of new accounts, including verification of their e-mail address.
 *
 * Passwords are transmitted directly over HTTPS to server actions and hashed server-side with
 * Argon2id (with transparent upgrades for legacy accounts).
 */
function AuthenticationFlow(props: AuthenticationFlowProps) {
    const { onClose, open, passwordResetRequest, registrationRedirectUrl,
            registrationRequest, user } = props;

    // Used to refresh the app context following authentication changes.
    const router = useRouter();

    // The initial state of the authentication flow depends on whether |user| is set. If so, they
    // are signed in to their account and we should display the associated information. If not, we
    // should enable them to either sign-in to or register for an account.
    const initialState: AuthenticationFlowState =
        user ? 'identity'
             : (passwordResetRequest ? 'lost-password-reset'
                                     : (registrationRequest ? 'register-complete'
                                                            : 'username'));

    const [ authFlowState, setAuthFlowState ] = useState<AuthenticationFlowState>(initialState);
    const [ passwordUpdateToken, setPasswordUpdateToken ] = useState<string>();

    const [ firstName, setFirstName ] = useState<string>();
    const [ username, setUsername ] = useState<string>();

    // ---------------------------------------------------------------------------------------------
    // Supporting callbacks for any state:
    // ---------------------------------------------------------------------------------------------
    const onRequestClose = useCallback((forceState?: AuthenticationFlowState) => {
        // Reset the authentication flow state back to the initial state, but don't rely on the
        // `initialState` member in case the flow included a sign in or sign out operation.
        const newState = typeof forceState === 'string' ? forceState
                                                        : (user ? 'identity' : 'username');

        setTimeout(() => setAuthFlowState(newState), 500);
        onClose();

    }, [ onClose, user ]);

    const onRequestCloseWithRedirect = useCallback((redirectUrl?: string) => {
        router.refresh();  // make sure that cookies are applied

        if (redirectUrl)
            router.push(redirectUrl);
        else
            router.replace('/');

        onRequestClose(/* forceState= */ 'identity');

    }, [ onRequestClose, router ]);

    // ---------------------------------------------------------------------------------------------
    // Supporting callbacks for the 'username' state:
    // ---------------------------------------------------------------------------------------------
    const onSubmitUsername = useCallback(async (username: string) => {
        const response = await confirmIdentityAction({ username });
        if (response.error)
            throw new Error(response.error);

        setUsername(username);

        if (response.success && response.activated) {
            if (!!response.authenticationOptions && browserSupportsWebAuthn()) {
                try {
                    const result = await startAuthentication(response.authenticationOptions);
                    const verification = await signInPasskeyAction({
                        username,
                        verification: result,
                    });

                    if (verification.success) {
                        router.refresh();
                        onRequestClose(/* forceState= */ 'identity');
                        return;
                    } else if (verification.error) {
                        console.error('Unable to use a passkey:', verification.error);
                    }
                } catch (error: any) {
                    console.error('Unable to use a passkey:', error);
                }
            }
            setAuthFlowState('login-password');
        } else if (response.success && !response.activated) {
            setAuthFlowState('activation-reminder');
        } else {
            setAuthFlowState('register');
        }
    }, [ onRequestClose, router ]);

    // ---------------------------------------------------------------------------------------------
    // Supporting callbacks for the 'login-password' and 'login-password-update' state:
    // ---------------------------------------------------------------------------------------------
    const onLostPassword = useCallback(() => setAuthFlowState('lost-password'), [ /* no deps */ ]);

    const onSubmitPassword = useCallback(async (plaintextPassword: string) => {
        const response = await signInPasswordAction({
            username: username!,
            password: plaintextPassword,
        });

        if (!response.success) {
            throw new Error(
                response.error || 'That is not the password we\'ve got on file. Try again?');
        }

        // The server can require the user to update their password, in which case they will not be
        // logged in just yet. Advance them to the update page when this is the case.
        if (response.requiredPasswordUpdateToken) {
            setPasswordUpdateToken(response.requiredPasswordUpdateToken);
            setAuthFlowState('login-password-update');
            return;
        }

        router.refresh();
        onRequestClose(/* forceState= */ 'identity');

    }, [ onRequestClose, router, username ]);

    const onSubmitUpdatePassword = useCallback(async (plaintextPassword: string) => {
        const response = await signInPasswordUpdateAction({
            password: plaintextPassword,
            passwordResetRequest: passwordUpdateToken!,
        });

        if (!response.success)
            throw new Error(response.error || 'Your password could not be updated. Try again?');

        router.refresh();
        onRequestClose(/* forceState= */ 'identity');

    }, [ onRequestClose, passwordUpdateToken, router ]);

    // ---------------------------------------------------------------------------------------------
    // Supporting callbacks for the 'lost-password' and 'lost-password-reset' states:
    // ---------------------------------------------------------------------------------------------
    const onRequestPasswordReset = useCallback(async () => {
        const response = await requestPasswordResetAction({
            username: username!,
        });

        return response.success;

    }, [ username ]);

    const onPasswordReset = useCallback(async (request: string, plaintextPassword: string) => {
        validatePassword(plaintextPassword, /* throwOnFailure= */ true);

        const response = await completePasswordResetAction({
            password: plaintextPassword,
            request,
        });

        if (!response.success) {
            throw new Error(
                response.error || 'The server was not able to save the new password. Try again?');
        }

        router.refresh();
        router.replace('/');
        onRequestClose(/* forceState= */ 'identity');

    }, [ onRequestClose, router ]);

    // ---------------------------------------------------------------------------------------------
    // Supporting callbacks for the 'register' state:
    // ---------------------------------------------------------------------------------------------
    const onRegistrationRequest
        = useCallback(async (plaintextPassword: string, request: PartialRegistrationRequest) =>
        {
            validatePassword(plaintextPassword, /* throwOnFailure= */ true);
            const response = await registerAction({
                ...request,

                username: username!,
                password: plaintextPassword,

                // The URL the user should be redirected to after confirming their e-mail address.
                redirectUrl: registrationRedirectUrl,
            });

            if (!response.success)
                throw new Error(response.error || 'The server was not able to create an account.');

            setAuthFlowState('register-confirm');
            setFirstName(request.firstName);

        }, [ registrationRedirectUrl, username ]);

    // ---------------------------------------------------------------------------------------------
    // Supporting callbacks for the 'identity' state:
    // ---------------------------------------------------------------------------------------------
    const onRequestAccount = useCallback(() => setAuthFlowState('identity-account'), []);
    const onRequestPasskeys = useCallback(() => setAuthFlowState('identity-passkeys'), []);
    const onRequestPassword = useCallback(() => setAuthFlowState('identity-password'), []);

    const onRequestPasswordChange = useCallback(
        async (currentPlaintextPassword: string, newPlaintextPassword: string) => {
            validatePassword(newPlaintextPassword, /* throwOnFailure= */ true);
            const response = await changePasswordAction({
                currentPassword: currentPlaintextPassword,
                newPassword: newPlaintextPassword,
            });

            return !!response.success;
        }, [ /* no dependencies */ ]);

    const onRequestSignOut = useCallback(async () => {
        const response = await signOutAction();
        if (!response.success)
            return;

        await clearOfflineScheduleCache();
        if (response.returnUrl)
            window.location.href = response.returnUrl;
        else
            window.location.reload();

    }, [ /* no dependencies */ ]);

    // ---------------------------------------------------------------------------------------------

    return (
        <LocalizationProvider dateAdapter={AdapterDayjs} dateLibInstance={dayjs}>
            <Dialog open={!!open} onClose={() => onRequestClose()} sx={kStyles.root} fullWidth>
            { authFlowState === 'username' &&
                <UsernameDialog onClose={onRequestClose}
                                onSubmit={onSubmitUsername} /> }
            { authFlowState === 'login-password' &&
                <LoginPasswordDialog onClose={onRequestClose}
                                     onLostPassword={onLostPassword}
                                     onSubmit={onSubmitPassword} /> }
            { (authFlowState === 'login-password-update' && passwordUpdateToken) &&
                <LoginPasswordUpdateDialog onClose={onRequestClose}
                                           onSubmit={onSubmitUpdatePassword} /> }
            { authFlowState === 'lost-password' &&
                <LostPasswordDialog onClose={onRequestClose}
                                    onRequestPasswordReset={onRequestPasswordReset} /> }
            { (authFlowState === 'lost-password-reset' && passwordResetRequest) &&
                <LostPasswordResetDialog onClose={onRequestClose}
                                         onPasswordReset={onPasswordReset}
                                         passwordResetRequest={passwordResetRequest} /> }
            { authFlowState === 'lost-password-complete' &&
                <LostPasswordCompleteDialog /> }
            { authFlowState === 'activation-reminder' &&
                <ActivationReminderDialog onClose={onRequestClose} /> }
            { (authFlowState === 'register' && username) &&
                <RegisterDialog onClose={onRequestClose}
                                onSubmit={onRegistrationRequest}
                                username={username} /> }
            { (authFlowState === 'register-confirm' && firstName) &&
                <RegisterConfirmDialog onClose={onRequestClose}
                                       firstName={firstName} /> }
            { (authFlowState === 'register-complete' && registrationRequest) &&
                <RegisterCompleteDialog onClose={onRequestCloseWithRedirect}
                                        registrationRequest={registrationRequest} /> }
            { (authFlowState === 'identity' && user) &&
                <IdentityDialog onClose={onRequestClose}
                                onRequestAccount={onRequestAccount}
                                onRequestPasskeys={onRequestPasskeys}
                                onRequestPassword={onRequestPassword}
                                onSignOut={onRequestSignOut}
                                user={user} /> }
            { (authFlowState === 'identity-account' && user) &&
                <IdentityAccountDialog onClose={onRequestClose} /> }
            { (authFlowState === 'identity-passkeys' && user) &&
                <IdentityPasskeysDialog onClose={onRequestClose} /> }
            { (authFlowState === 'identity-password' && user) &&
                <IdentityPasswordDialog onClose={onRequestClose}
                                        onSubmit={onRequestPasswordChange} /> }
            </Dialog>
        </LocalizationProvider>
    );
}

/**
 * Set the default export to `AuthenticationFlow` to allow <LazyAuthenticationFlow> to work.
 */
export default AuthenticationFlow;
