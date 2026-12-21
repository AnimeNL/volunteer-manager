// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { TextFieldElement } from '@components/proxy/react-hook-form-mui';

import Alert from '@mui/material/Alert';
import AttributionIcon from '@mui/icons-material/Attribution';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import LockResetIcon from '@mui/icons-material/LockReset';
import PauseIcon from '@mui/icons-material/Pause';
import PinIcon from '@mui/icons-material/Pin';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import UnpublishedIcon from '@mui/icons-material/Unpublished';

import type { ServerAction } from '@lib/serverAction';
import { QuickActionButton } from '@app/admin/components/QuickActionButton';

/**
 * Props accepted by the <AccountQuickActions> component.
 */
interface AccountQuickActionsProps {
    /**
     * First name of the account holder, to contextualise warning prompts.
     */
    firstName: string;

    /**
     * Reason that the account has been suspended, if any.
     */
    restricted?: string;

    /**
     * Server action to invoke when the account should be activated.
     */
    activateAccountFn?: ServerAction;

    /**
     * Server action to invoke when the account should be deactivated.
     */
    deactivateAccountFn?: ServerAction;

    /**
     * Server action to invoke when the account should be suspended.
     */
    restrictFn?: ServerAction;

    /**
     * Server action to invoke when the account should be unsuspended.
     */
    unrestrictFn?: ServerAction;

    /**
     * Server action to invoke when the account's password should be reset.
     */
    resetPasswordFn?: ServerAction;

    /**
     * Server action to invoke when an access code should be created.
     */
    createAccessCodeFn?: ServerAction;

    /**
     * Server action to invoke when the account should be impersonated.
     */
    impersonateFn?: ServerAction;
}

/**
 * The <AccountQuickActions> component provides a number of quick actions to alter the state
 * of the account that's being viewed, for example to (de)activate it or change its password. The
 * user interface will be built based on the server actions passed to this component.
 */
export function AccountQuickActions(props: AccountQuickActionsProps) {
    return (
        <>
            { !!props.deactivateAccountFn &&
                <QuickActionButton
                    action={props.deactivateAccountFn}
                    color="error"
                    icon={ <UnpublishedIcon /> }
                    label="Deactivate"
                    submitColor="error"
                    submitLabel="Deactivate"
                    title="Deactivate the account"
                    description={
                        <>
                            Deactivating the account owned by <strong>{props.firstName}</strong>
                            {' '}will sign them out, and stops them from being able to sign in
                            again.
                        </>
                    } /> }

            { !!props.activateAccountFn &&
                <QuickActionButton
                    action={props.activateAccountFn}
                    color="success"
                    icon={ <CheckCircleIcon /> }
                    label="Activate"
                    submitColor="success"
                    submitLabel="Activate"
                    title="Activate the account"
                    description={
                        <>
                            Activate <strong>{props.firstName}</strong>'s account on their behalf,
                            which may be useful in case they aren't receiving our e-mail messages.
                        </>
                    } /> }

            { !!props.restrictFn &&
                <QuickActionButton
                    action={props.restrictFn}
                    color="error"
                    icon={ <PauseIcon /> }
                    label="Restrict"
                    submitColor="error"
                    submitLabel="Restrict"
                    title="Restrict this account"
                    description={
                        <>
                            Restricting the account owned by <strong>{props.firstName}</strong>
                            {' '}will stop them from being approved as volunteers in any of our
                            teams. The reason will remain private.
                        </>
                    }>
                    <TextFieldElement name="reason" label="Reason" size="small" fullWidth
                                      required sx={{ mt: 2 }} />
                </QuickActionButton> }

            { !!props.unrestrictFn &&
                <QuickActionButton
                    action={props.unrestrictFn}
                    color="success"
                    icon={ <PlayArrowIcon /> }
                    label="Unrestrict"
                    submitColor="success"
                    submitLabel="Unrestrict"
                    title="Unrestrict this account"
                    description={
                        <>
                            Removing the restriction from the account owned by
                            <strong> {props.firstName}</strong> will enable their applications
                            to be approved again by team leads.
                        </>
                    }>
                    <Alert severity="warning" sx={{ mt: 2 }}>
                        <strong>Reason for the restriction</strong>: {props.restricted}
                    </Alert>
                </QuickActionButton> }

            { !!props.resetPasswordFn &&
                <QuickActionButton
                    action={props.resetPasswordFn}
                    icon={ <LockResetIcon /> }
                    label="Reset password"
                    submitColor="success"
                    submitLabel="Request"
                    title="Request a password reset"
                    description={
                        <>
                            Request a password reset link for <strong>{props.firstName}</strong>,
                            using which they can immediately reset their password. The link is
                            yours to share with them.
                        </>
                    } /> }

            { !!props.createAccessCodeFn &&
                <QuickActionButton
                    action={props.createAccessCodeFn}
                    icon={ <PinIcon /> }
                    label="Access code"
                    submitColor="success"
                    submitLabel="Request"
                    title="Request an access code"
                    description={
                        <>
                            Request an access code for <strong>{props.firstName}</strong> using
                            which they can sign in to their account once to reset their password.
                        </>
                    } /> }

            { !!props.impersonateFn &&
                <QuickActionButton
                    action={props.impersonateFn}
                    icon={ <AttributionIcon /> }
                    label="Impersonate"
                    submitColor="success"
                    submitLabel="Impersonate"
                    title="Impersonate this account"
                    description={
                        <>
                            You can impersonate <strong>{props.firstName}</strong>, which means
                            that you will be signed in to their account. You will be back to your
                            own account after signing out.
                        </>
                    } /> }
        </>
    );
}
