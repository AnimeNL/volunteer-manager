// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import type { PublicKeyCredentialCreationOptionsJSON, RegistrationResponseJSON }
    from '@simplewebauthn/server';
import { cookies } from 'next/headers';
import { forbidden, notFound } from 'next/navigation';
import { generateRegistrationOptions, verifyRegistrationResponse } from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { z } from 'zod/v4';

import type { AuthActionResult } from './ActionHelpers';
import type { User } from '../User';
import { LogBuilder } from '@lib/log';
import { RecordErrorLog, kLogSeverity } from '@lib/ErrorLog';
import { checkRateLimit, resetRateLimit } from '@lib/RateLimit';
import { consumePasskeyChallengeCookie, writePasskeyChallengeCookie } from '../PasskeyChallenge';
import { deleteUserPasskey, retrieveUserPasskeys, storeUserPasskey } from '../PasskeyStore';
import { determineEnvironment } from '@lib/Environment';
import { formatDate } from '@lib/Temporal';
import { getAuthRequestMetadata } from './ActionHelpers';
import { requireAuthenticationContext } from '../AuthenticationContext';
import { verifyUserCredentials } from '../AccountStore';

import { kAuthRateLimits } from '../Constants';

const kCreatePasskeyChallengeInput = z.object({
    currentPassword: z.string().min(1).max(128),
});

const kRegisterPasskeyInput = z.object({
    name: z.string().trim().max(128).optional(),
    registration: z.custom<RegistrationResponseJSON>(
        value => !!value && typeof value === 'object' && typeof (value as any).id === 'string'),
});

const kDeletePasskeyInput = z.object({
    id: z.number().int().positive(),
    currentPassword: z.string().min(1).max(128),
});

/**
 * Passkey entry returned to the client UI.
 */
export interface PasskeyListEntry {
    id: number;
    label: string;
    description: string;
}

/**
 * Result returned by `listPasskeysAction()`.
 */
interface ListPasskeysResult {
    success: boolean;
    error?: string;
    passkeys?: PasskeyListEntry[];
}

/**
 * Result returned by `createPasskeyChallengeAction()`.
 */
interface CreatePasskeyChallengeResult {
    success: boolean;
    error?: string;
    options?: {
        optionsJSON: PublicKeyCredentialCreationOptionsJSON;
    };
}

/**
 * Lists all WebAuthn passkeys registered for the signed-in user under the current RP ID.
 */
export async function listPasskeysAction(): Promise<ListPasskeysResult> {
    const { user } = await requireAuthenticationContext();
    if (!user.username)
        forbidden();

    const meta = await getAuthRequestMetadata();
    const credentials = await retrieveUserPasskeys(user.id, meta.rpId);

    const passkeys = credentials.map(credential => {
        const label = credential.name ?? `Passkey #${credential.passkeyId}`;

        let description = `Created on ${formatDate(credential.created, 'DD/MM/YYYY')}`;
        if (credential.lastUsed)
            description += `, last used on ${formatDate(credential.lastUsed, 'DD/MM/YYYY')}`;
        else
            description += ', never used';

        return { id: credential.passkeyId, label, description };
    });

    return { success: true, passkeys };
}

/**
 * Verifies the signed-in user's current password (disallowing one-time access codes) before
 * permitting sensitive passkey management actions. Returns an error message on failure.
 */
async function verifyCurrentPasswordForPasskeyAction(
    user: User,
    currentPassword: string,
    ip: string): Promise<string | undefined>
{
    if (!user.username)
        return 'Unable to verify your current password.';

    const userKey = String(user.id);
    if (!checkRateLimit('signin-ip', ip, kAuthRateLimits.signInByIp).allowed ||
        !checkRateLimit(
            'password-change-user', userKey, kAuthRateLimits.passwordChangeByUser).allowed)
    {
        return 'Too many password verification attempts. Please wait a few minutes and try again.';
    }

    const verification = await verifyUserCredentials(
        user.username, currentPassword, { allowAccessCode: false });

    if (!verification.authenticated || verification.authType !== 'password' ||
        verification.userId !== user.id)
    {
        return 'That is not your current password.';
    }

    resetRateLimit('password-change-user', userKey);
    return undefined;
}

/**
 * Generates WebAuthn registration options for the signed-in user after verifying their current
 * password and stores the single-use challenge in a sealed `HttpOnly` cookie.
 */
export async function createPasskeyChallengeAction(
    input: { currentPassword: string }): Promise<CreatePasskeyChallengeResult>
{
    const { user } = await requireAuthenticationContext(undefined, { bypassCache: true });

    if (!user.username)
        forbidden();

    const parsed = kCreatePasskeyChallengeInput.safeParse(input);
    if (!parsed.success)
        return { success: false, error: 'Please enter your current password.' };

    const meta = await getAuthRequestMetadata();
    const passwordError = await verifyCurrentPasswordForPasskeyAction(
        user, parsed.data.currentPassword, meta.ip);
    if (passwordError)
        return { success: false, error: passwordError };

    const environment = await determineEnvironment();
    if (!environment)
        notFound();

    const existingCredentials = await retrieveUserPasskeys(user.id, meta.rpId);

    const options = await generateRegistrationOptions({
        rpName: `AnimeCon ${environment.title}`,
        rpID: meta.rpId,
        userName: user.username,
        userDisplayName: user.name,
        attestationType: 'none',
        excludeCredentials: existingCredentials.map(credential => ({
            id: isoBase64URL.fromBuffer(credential.credentialId),
        })),
        authenticatorSelection: {
            residentKey: 'preferred',
            userVerification: 'required',
        },
    });

    if (!options?.challenge)
        return { success: false, error: 'Unable to generate a registration response' };

    writePasskeyChallengeCookie(await cookies(), {
        challenge: options.challenge,
        flow: 'register',
        rpId: meta.rpId,
        userId: user.id,
    });

    return {
        success: true,
        options: { optionsJSON: options },
    };
}

/**
 * Verifies a WebAuthn passkey registration response against the sealed challenge cookie and saves
 * the credential to `users_passkeys`.
 */
export async function registerPasskeyAction(
    input: { name?: string; registration: RegistrationResponseJSON })
        : Promise<AuthActionResult>
{
    const { user } = await requireAuthenticationContext(undefined, { bypassCache: true });

    if (!user.username)
        forbidden();

    const parsed = kRegisterPasskeyInput.safeParse(input);
    if (!parsed.success)
        return { success: false, error: 'Invalid passkey registration request.' };

    const meta = await getAuthRequestMetadata();
    const expectedChallenge = consumePasskeyChallengeCookie(await cookies(), {
        flow: 'register',
        rpId: meta.rpId,
        userId: user.id,
    });

    if (!expectedChallenge)
        return { success: false, error: 'You are not currently in a passkey registration flow' };

    let verification: Awaited<ReturnType<typeof verifyRegistrationResponse>>;
    try {
        verification = await verifyRegistrationResponse({
            response: parsed.data.registration,
            expectedChallenge,
            expectedOrigin: meta.origin,
            expectedRPID: meta.rpId,
            requireUserVerification: true,
        });
    } catch (error: unknown) {
        RecordErrorLog({
            error: error instanceof Error ? error : new Error(String(error)),
            requestUrl: { pathname: '/register-passkey' },
            severity: kLogSeverity.Warning,
            user,
        });

        return { success: false, error: 'The passkey registration could not be verified' };
    }

    if (!verification.verified || !verification.registrationInfo) {
        RecordErrorLog({
            error: new Error('WebAuthn registration response was not verified'),
            requestUrl: { pathname: '/register-passkey' },
            severity: kLogSeverity.Warning,
            user,
        });

        return { success: false, error: 'The passkey registration could not be verified' };
    }

    await storeUserPasskey(user.id, meta.rpId, parsed.data.name, verification.registrationInfo);

    LogBuilder.for('AccountPasskeyCreate')
        .withInitiatorUser(user)
        .withSeverity('Debug')
        .record();

    return { success: true };
}

/**
 * Deletes one of the signed-in user's registered passkeys after verifying their current password.
 */
export async function deletePasskeyAction(
    input: { id: number; currentPassword: string }): Promise<AuthActionResult>
{
    const { user } = await requireAuthenticationContext(undefined, { bypassCache: true });

    if (!user.username)
        forbidden();

    const parsed = kDeletePasskeyInput.safeParse(input);
    if (!parsed.success)
        return { success: false, error: 'Please enter your current password.' };

    const meta = await getAuthRequestMetadata();
    const passwordError = await verifyCurrentPasswordForPasskeyAction(
        user, parsed.data.currentPassword, meta.ip);
    if (passwordError)
        return { success: false, error: passwordError };

    const credentialDeleted = await deleteUserPasskey(user.id, parsed.data.id);

    LogBuilder.for('AccountPasskeyDelete')
        .withCondition(credentialDeleted)
        .withInitiatorUser(user)
        .withSeverity('Debug')
        .record();

    return { success: true };
}
