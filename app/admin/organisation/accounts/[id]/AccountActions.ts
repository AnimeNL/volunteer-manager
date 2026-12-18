// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { type ZodType, z } from 'zod/v4';

import type { CommunicationLanguage } from '@lib/database';
import type { PermissionAccessCheck } from '@lib/auth/access';
import type { ServerActionResult } from '@lib/serverAction';
import type { User } from '@lib/auth';
import { LogBuilder } from '@lib/log';
import { PromptExecutor } from '@lib/ai/PromptExecutor';
import { PromptFactory } from '@lib/ai/PromptFactory';
import { canManageTargetAccount } from './canManageTargetAccount';
import { createPasswordResetToken, createUserAccessCode, impersonateUser, isUsernameAvailable,
    requireAuthentication, requireAuthenticationContext, revokeAllUserSessions } from '@lib/auth';
import { executeServerAction, kNoDataRequired } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { nanoid } from '@lib/nanoid';
import { readExampleMessages, writeExampleMessagesForUser } from '@lib/ai/ExampleMessages';
import { writeUserSettings } from '@lib/UserSettings';
import db, { tFeedback, tNardoPersonalised, tOutboxEmail, tStorage, tSubscriptions, tUsers,
    tUsersAuth, tUsersPasskeys } from '@lib/database';

import { kCommunicationLanguage, kFileType } from '@lib/database';
import { kTemporalPlainDate } from '@lib/ZodHelpers';

const kRootAccountError = 'You are not allowed to manage a root account…';

const kUpdateAccountsPermission: PermissionAccessCheck = {
    permission: 'organisation.accounts',
    operation: 'update',
};

/**
 * Verifies that the signed-in admin holds `permission` (bypassing the authentication cache) and
 * is permitted to manage `targetUserId`. Returns the administrator's `User`, or an error result
 * when a non-root administrator attempts to manage a `root` account.
 */
async function requireAccountMutation(
    targetUserId: number,
    permission: PermissionAccessCheck = kUpdateAccountsPermission)
        : Promise<User | { success: false; error: string }>
{
    const { access: adminAccess, user: adminUser } = await requireAuthenticationContext(
        permission, { bypassCache: true });

    const manageable = await canManageTargetAccount(adminAccess, targetUserId);
    if (manageable === undefined)
        notFound();

    if (!manageable)
        return { success: false, error: kRootAccountError };

    return adminUser;
}

/**
 * Executes an authenticated account mutation for `userId` after verifying both the required
 * permission and that the caller is permitted to manage the target account.
 */
async function executeAccountMutation<T extends ZodType>(
    userId: number,
    formData: unknown,
    schema: T,
    action: (data: z.output<T>, adminUser: User, props: { host?: string; ip?: string }) =>
        Promise<ServerActionResult>,
    permission: PermissionAccessCheck = kUpdateAccountsPermission)
{
    return executeServerAction(formData, schema, async (data, props) => {
        const adminUser = await requireAccountMutation(userId, permission);
        if ('success' in adminUser)
            return adminUser;

        return action(data, adminUser, props);
    });
}

/**
 * Server action that activates the account identified by the given `userId`.
 */
export async function activateAccount(userId: number, formData: unknown) {
    return executeAccountMutation(userId, formData, kNoDataRequired, async (_data, adminUser) => {
        const affectedRows = await db.update(tUsers)
            .set({
                activated: true
            })
            .where(tUsers.userId.equals(userId))
            .executeUpdate();

        if (!affectedRows)
            return { success: false, error: 'Unable to activate their account…' };

        invalidateCache('user.auth', { userId });

        LogBuilder.for('AdminUpdateActivation')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .record({ action: 'Activated' });

        return {
            success: true,
            message: 'Their account has been activated',
            refresh: true,
        };
    });
}

/**
 * Server action that can be used to anonymize an account.
 */
export async function anonymizeAccount(userId: number, formData: unknown) {

    /**
     * Array of accounts that cannot by anonymized. This is to protect the system in case someone
     * goes on a rampage, which may be difficult to distinguish from a periodic prune.
     */
    const kUnanonymizableUserIds = [
        /* Peter= */ 1,
        /* Ferdi= */ 3,
        /* Nardo= */ 4,
    ];

    return executeAccountMutation(userId, formData, kNoDataRequired, async (_data, adminUser) => {
        if (kUnanonymizableUserIds.includes(userId))
            return { success: false, error: 'This account is not allowed to be anonymized.' };

        const uniqueHash = nanoid(8);

        const affectedRows = await db.transaction(async tx => {
            const affectedRows = await tx.update(tUsers)
                .set({
                    username: `${uniqueHash}@animecon.team`,
                    firstName: uniqueHash,
                    lastName: '(anonymized)',
                    displayName: null,
                    gender: 'Other',
                    birthdate: null,
                    phoneNumber: null,
                    discordHandle: null,
                    discordHandleUpdated: null,
                    avatarId: null,
                    privileges: 0n,
                    participationSuspended: null,
                    permissionsGrants: null,
                    permissionsRevokes: null,
                    permissionsEvents: null,
                    permissionsTeams: null,
                    challenge: null,
                    activated: false,
                    anonymized: tx.currentZonedDateTime(),
                    sessionToken: tUsers.sessionToken.add(1),
                })
                .where(tUsers.userId.equals(userId))
                .executeUpdate();

            await tx.update(tOutboxEmail)
                .set({
                    outboxTo: `${uniqueHash}@animecon.team`
                })
                .where(tOutboxEmail.outboxToUserId.equals(userId))
                .executeUpdate();

            await tx.update(tFeedback)
                .set({
                    feedbackAssignedUserId: null,
                })
                .where(tFeedback.feedbackAssignedUserId.equals(userId))
                .executeUpdate();

            await tx.deleteFrom(tFeedback)
                .where(tFeedback.userId.equals(userId))
                .executeDelete();

            await tx.deleteFrom(tNardoPersonalised)
                .where(tNardoPersonalised.nardoPersonalisedUserId.equals(userId))
                .executeDelete();

            await tx.deleteFrom(tStorage)
                .where(tStorage.userId.equals(userId))
                .executeDelete();

            await tx.deleteFrom(tSubscriptions)
                .where(tSubscriptions.subscriptionUserId.equals(userId))
                .executeDelete();

            await tx.deleteFrom(tUsersAuth)
                .where(tUsersAuth.userId.equals(userId))
                .executeDelete();

            await tx.deleteFrom(tUsersPasskeys)
                .where(tUsersPasskeys.userId.equals(userId))
                .executeDelete();

            return affectedRows;
        });

        if (!affectedRows)
            return { success: false, error: 'The account could not be anonymized…' };

        await revokeAllUserSessions(userId);
        invalidateCache('user.profile', { userId });

        LogBuilder.for('AdminAnonymizeAccount')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .withSeverity('Error')
            .record();

        return {
            success: true,
            message: 'The account has been anonymized successfully',
            redirect: '/admin/organisation/accounts',
        };
    }, { permission: 'organisation.accounts', operation: 'delete' });
}

/**
 * Server action that confirms the account's associated Discord handle as having been verified.
 */
export async function confirmDiscord(userId: number, formData: unknown) {
    return executeAccountMutation(userId, formData, kNoDataRequired, async (_data, adminUser) => {
        const affectedRows = await db.update(tUsers)
            .set({
                discordHandleUpdated: null,
            })
            .where(tUsers.userId.equals(userId)
                .and(tUsers.discordHandleUpdated.isNotNull()))
            .executeUpdate();

        LogBuilder.for('AdminVerifyDiscord')
            .withCondition(!!affectedRows)
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .record();

        return {
            success: true,
            refresh: true,
            close: true,
        };
    });
}

/**
 * Server action that associates an access code with the account identified by the given `userId`
 */
export async function createAccessCode(userId: number, formData: unknown) {
    return executeAccountMutation(userId, formData, kNoDataRequired, async (_data, adminUser) => {
        const accessCode = await createUserAccessCode(userId);
        if (!accessCode)
            return { success: false, error: 'Unable to create a new access code…' };

        LogBuilder.for('AdminResetAccessCode')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .withSeverity('Error')
            .record();

        return { success: true, message: `Their access code is: **${accessCode}**` };
    });
}

/**
 * Zod type that describes the data required when creating an account.
 */
const kCreateAccountData = z.object({
    username: z.string().email(),
    gender: z.string().nonempty(),
    firstName: z.string().nonempty(),
    lastName: z.string().nonempty(),
});

/**
 * Server action that creates an account with the given `formData`.
 */
export async function createAccount(formData: unknown) {
    return executeServerAction(formData, kCreateAccountData, async (data) => {
        const { user: adminUser } = await requireAuthenticationContext(
            { permission: 'organisation.accounts', operation: 'create' },
            { bypassCache: true });

        if (!await isUsernameAvailable(data.username))
            return { success: false, error: 'This e-mail address already has an account…' };

        const userId = await db.insertInto(tUsers)
            .set({
                username: data.username,
                gender: data.gender,
                firstName: data.firstName,
                lastName: data.lastName,
                activated: true,
            })
            .returningLastInsertedId()
            .executeInsert();

        if (!userId)
            return { success: false, error: 'Unable to store the new account in the database…' };

        // Note that we deliberately do not publish creation of this account, as this is considered
        // an override action by an administrator. For similar reasons we don't send them an e-mail
        // that their account has been created either.

        LogBuilder.for('AccountRegister')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .record();

        return {
            success: true,
            redirect: `/admin/organisation/accounts/${userId}`,
        };
    });
}

/**
 * Server action that deactivates the account identified by the given `userId`
 */
export async function deactivateAccount(userId: number, formData: unknown) {
    return executeAccountMutation(userId, formData, kNoDataRequired, async (_data, adminUser) => {
        const affectedRows = await db.update(tUsers)
            .set({
                activated: false,
                sessionToken: tUsers.sessionToken.add(1),
            })
            .where(tUsers.userId.equals(userId))
            .executeUpdate();

        if (!affectedRows)
            return { success: false, error: 'Unable to deactivate their account…' };

        await revokeAllUserSessions(userId);
        invalidateCache('user.auth', { userId });

        LogBuilder.for('AdminUpdateActivation')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .record({ action: 'Deactived' });

        return {
            success: true,
            message: 'Their account has been deactivated',
            refresh: true,
        };
    });
}

/**
 * Server action that deletes the avatar with the given `fileId` from storage.
 */
export async function deleteAvatar(userId: number, fileId: number, formData: unknown) {
    return executeAccountMutation(userId, formData, kNoDataRequired, async (_data, adminUser) => {
        const alternativeAvatar = await db.selectFrom(tStorage)
            .innerJoin(tUsers)
                .on(tUsers.userId.equals(tStorage.userId))
            .where(tStorage.userId.equals(userId)
                .and(tStorage.fileType.equals(kFileType.Avatar))
                .and(tStorage.fileId.notEquals(fileId)))
            .selectOneColumn(tStorage.fileId)
            .orderBy(tUsers.avatarId.equals(tStorage.fileId), 'desc')
                .orderBy(tStorage.fileDate, 'desc')
            .limit(1)
            .executeSelectNoneOrOne();

        const affectedRows = await db.transaction(async tx => {
            const affectedRows = await tx.deleteFrom(tStorage)
                .where(tStorage.fileId.equals(fileId)
                    .and(tStorage.userId.equals(userId)))
                .executeDelete();

            await tx.update(tUsers)
                .set({
                    avatarId: alternativeAvatar
                })
                .where(tUsers.userId.equals(userId))
                .executeUpdate();

            return affectedRows;
        });

        if (!affectedRows)
            return { success: false, error: 'The avatar could not be deleted from the database' };

        invalidateCache('user.profile', { userId });

        LogBuilder.for('AdminDeleteAvatar')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .withSeverity('Warning')
            .record();

        return { success: true };
    }, 'organisation.avatars');
}

/**
 * Server action that signs the user in to the account identified by the given `userId`
 */
export async function impersonate(userId: number, formData: unknown) {
    return executeAccountMutation(
        userId, formData, kNoDataRequired, async (_data, adminUser, props) => {
        const impersonatedUser = await impersonateUser(userId, {
            impersonatorUserId: adminUser.id,
            returnUrl: `/admin/organisation/accounts/${userId}`,
            ip: props.ip,
        });

        if (!impersonatedUser)
            notFound();

        LogBuilder.for('AdminImpersonateVolunteer')
            .withInitiatorUser(adminUser)
            .withAffectedUser(impersonatedUser)
            .withSeverity('Error')
            .record();

        return {
            success: true,
            message: 'Impersonation successful. You are being redirected…',
            redirect: '/',
        };
    }, 'organisation.impersonation');
}

/**
 * Server action resets the password of the account identified by the given `userId`
 */
export async function resetPassword(userId: number, formData: unknown) {
    return executeAccountMutation(
        userId, formData, kNoDataRequired, async (_data, adminUser, props) => {
        const passwordResetRequest = await createPasswordResetToken(userId);
        if (!passwordResetRequest)
            notFound();

        LogBuilder.for('AdminResetPasswordLink')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .withSeverity('Error')
            .record();

        const passwordResetLink =
            `https://${props.host}/?password-reset-request=${passwordResetRequest}`;

        return { success: true, message: passwordResetLink };
    });
}

/**
 * Server action that sets the user's selected avatar to `fileId`.
 */
export async function setDefaultAvatar(userId: number, fileId: number, formData: unknown) {
    return executeAccountMutation(userId, formData, kNoDataRequired, async (_data, adminUser) => {
        const existingAvatar = await db.selectFrom(tStorage)
            .where(tStorage.fileId.equals(fileId)
                .and(tStorage.userId.equals(userId))
                .and(tStorage.fileType.equals(kFileType.Avatar)))
            .selectOneColumn(tStorage.fileId)
            .executeSelectNoneOrOne();

        if (!existingAvatar)
            return { success: false, error: 'The avatar could not be updated in the database' };

        const affectedRows = await db.update(tUsers)
            .set({
                avatarId: fileId
            })
            .where(tUsers.userId.equals(userId))
            .executeUpdate();

        if (!affectedRows)
            return { success: false, error: 'The avatar could not be updated in the database' };

        invalidateCache('user.profile', { userId });

        LogBuilder.for('AdminUpdateAvatar')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .withSeverity('Warning')
            .record();

        return { success: true };
    }, 'organisation.avatars');
}

/**
 * Data associated with a account information update.
 */
const kAccountPermissionData = z.object({
    firstName: z.string().nonempty(),
    lastName: z.string().nonempty(),
    displayName: z.string().optional(),
    language: z.enum(kCommunicationLanguage).or(z.literal('clear')).optional(),
    birthdate: kTemporalPlainDate.nullish(),
    gender: z.string().optional(),
    username: z.string().optional(),
    phoneNumber: z.string().optional(),
    discordHandle: z.string().optional(),
});

/**
 * Server Action called when the account information is being updated.
 */
export async function updateAccountInformation(userId: number, formData: unknown) {
    return executeAccountMutation(
        userId, formData, kAccountPermissionData, async (data, adminUser) => {
        const currentUser = await db.selectFrom(tUsers)
            .where(tUsers.userId.equals(userId))
            .select({
                firstName: tUsers.firstName,
                lastName: tUsers.lastName,
                displayName: tUsers.displayName,
                language: tUsers.language,
                birthdate: db.dateAsString(tUsers.birthdate),
                gender: tUsers.gender,
                username: tUsers.username,
                phoneNumber: tUsers.phoneNumber,
                discordHandle: tUsers.discordHandle,
            })
            .executeSelectNoneOrOne();

        if (!currentUser)
            notFound();

        if (typeof data.username === 'string' && data.username !== currentUser.username) {
            const available = await isUsernameAvailable(data.username);
            if (!available)
                return { success: false, error: 'This e-mail address is already in use' };
        }

        let language: CommunicationLanguage | null = null;
        if (!!data.language && Object.keys(kCommunicationLanguage).includes(data.language))
            language = data.language as CommunicationLanguage;

        const affectedRows = await db.update(tUsers)
            .set({
                firstName: data.firstName,
                lastName: data.lastName,
                displayName: data.displayName?.length ? data.displayName : null,
                language,
                birthdate: data.birthdate,
                gender: data.gender,
                username: data.username,
                phoneNumber: data.phoneNumber,
                discordHandle: data.discordHandle,
            })
            .where(tUsers.userId.equals(userId))
            .executeUpdate();

        if (!affectedRows)
            return { success: false, error: 'Unable to update the existing user information' };

        invalidateCache('user.profile', { userId });

        LogBuilder.for('AdminUpdateVolunteer')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .withSeverity('Warning')
            .withDiff({
                'First Name': { before: currentUser.firstName, after: data.firstName },
                'Last Name': { before: currentUser.lastName, after: data.lastName },
                'Display Name': {
                    before: currentUser.displayName ?? '',
                    after: data.displayName?.length ? data.displayName : ''
                },
                'Language': { before: currentUser.language ?? '', after: language ?? '' },
                'Birthdate': {
                    before: currentUser.birthdate ?? '',
                    after: data.birthdate?.toString() ?? ''
                },
                'Gender': { before: currentUser.gender, after: data.gender ?? '' },
                'Username': { before: currentUser.username ?? '', after: data.username ?? '' },
                'Phone Number': {
                    before: currentUser.phoneNumber ?? '',
                    after: data.phoneNumber ?? ''
                },
                'Discord': {
                    before: currentUser.discordHandle ?? '',
                    after: data.discordHandle ?? ''
                },
            })
            .record();

        return { success: true, refresh: true };
    });
}

/**
 * Data associated with an account settings update.
 */
const kAccountSettingsData = z.object({
    /**
     * Example messages that are used to personalise generated AI responses.
     */
    exampleMessages: z.array(z.string().max(4_000).nullish()).max(10),
});

/**
 * Server Action called when the account settings are being updated.
 */
export async function updateAccountSettings(userId: number, formData: unknown) {
    return executeServerAction(formData, kAccountSettingsData, async (data, props) => {
        if (props.user.id !== userId) {
            const adminUser = await requireAccountMutation(userId);
            if ('success' in adminUser)
                return adminUser;
        } else {
            await requireAuthentication(props.authenticationContext);
        }

        const previousMessages = await readExampleMessages(userId);
        const nextMessages = data.exampleMessages.filter(
            (message): message is string => typeof message === 'string' && message.length > 0);

        const unchanged =
            previousMessages.length === nextMessages.length &&
            previousMessages.every((message, index) => message === nextMessages[index]);

        if (!unchanged) {
            // Write the example messages to the database.
            const storedExampleMessages =
                await writeExampleMessagesForUser(userId, nextMessages);

            // Re-generate the personality prompt for this particular user:
            let personalityPrompt: string | undefined;
            if (!!storedExampleMessages) {
                const prompt = PromptFactory.createById('personality-description-prompt');
                if (!prompt)
                    notFound();

                const executor = PromptExecutor.forPrompt(prompt);
                const personality = await executor.execute({
                    input: JSON.stringify(nextMessages),
                });

                if (!personality.success)
                    return { success: false, error: 'Unable to generate your style description' };

                personalityPrompt = personality.text;
            }

            await writeUserSettings(userId, {
                'ai-communication-personality-prompt': personalityPrompt
            });
        }

        return {
            success: true,
            refresh: true,
            message: 'Your updated settings have been saved!'
        };
    });
}

/**
 * Type describing the data required to update an account's settings.
 */
export type AccountSettingsData = z.infer<typeof kAccountSettingsData>;

/**
 * Data associated with an account settings update.
 */
const kUpdateAccountSuspensionData = z.object({
    reason: z.string().optional(),
});

/**
 * Server Action called when the account's suspension status should be updated.
 */
export async function updateAccountSuspension(userId: number, suspend: boolean, formData: unknown) {
    return executeAccountMutation(
        userId, formData, kUpdateAccountSuspensionData, async (data, adminUser) => {
        if (!!suspend && !data.reason?.length)
            return { success: false, error: 'A reason for the suspension must be given…' };

        const affectedRows = await db.update(tUsers)
            .set({
                participationSuspended: suspend ? data.reason : null,
            })
            .where(tUsers.userId.equals(userId))
            .executeUpdate();

        if (!affectedRows)
            return { success: false, error: 'Unable to update the suspension status…' };

        LogBuilder.for('AdminSuspendVolunteer')
            .withInitiatorUser(adminUser)
            .withAffectedUser(userId)
            .withSeverity('Error')
            .record({
                action: suspend ? 'Restricted' : 'Unrestricted',
            });

        return { success: true, refresh: true };
    });
}
