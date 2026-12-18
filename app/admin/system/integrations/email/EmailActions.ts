// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { SmtpMessage } from '@lib/integrations/smtp/SmtpMessage';
import { createSmtpClient } from '@lib/integrations/smtp';
import { executeServerAction, kNoDataRequired } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { readSetting } from '@lib/Settings';
import { requireAuthentication } from '@lib/auth';
import db, { tEmailAccounts, tTeams } from '@lib/database';

import { kMaskedSecret } from '@app/admin/components/MaskedSecret';

/**
 * Zod type that describes information required in order to create a new e-mail account.
 */
const kCreateEmailAccountData = z.object({
    address: z.email(),
});

/**
 * Server Action that creates a new e-mail account and redirects to its configuration page.
 */
export async function createEmailAccount(formData: unknown) {
    return executeServerAction(formData, kCreateEmailAccountData, async (data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.integrations');

        const existingAccount = await db.selectFrom(tEmailAccounts)
            .where(tEmailAccounts.emailAccountAddress.equals(data.address)
                .and(tEmailAccounts.emailAccountDeleted.isNull()))
            .selectCountAll()
            .executeSelectNoneOrOne();

        if (!!existingAccount)
            return { success: false, error: 'An account with that e-mail address already exists…' };

        const insertId = await db.insertInto(tEmailAccounts)
            .set({
                emailAccountAddress: data.address,
                emailAccountSmtpHostname: '',
                emailAccountSmtpPort: 587,
                emailAccountSmtpUsername: '',
                emailAccountSmtpPassword: '',
                emailAccountCreated: db.currentZonedDateTime(),
                emailAccountUpdated: db.currentZonedDateTime(),
                emailAccountDeleted: null,
            })
            .returningLastInsertedId()
            .executeInsert();

        if (!insertId)
            return { success: false, error: 'Unable to store the e-mail account in the database…' };

        LogBuilder.for('CreateEmailAddress')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                address: data.address,
            });

        return {
            success: true,
            redirect: `/admin/system/integrations/email/${insertId}`,
        };
    });
}

/**
 * Server Action that soft-deletes the e-mail account identified by `accountId`.
 */
export async function deleteEmailAccount(accountId: number, formData: unknown) {
    return executeServerAction(formData, kNoDataRequired, async (_data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.integrations');

        if (!Number.isSafeInteger(accountId))
            notFound();

        const defaultAccountId = await readSetting('integration-email-default-account-id') ?? 1;
        if (accountId === defaultAccountId)
            return { success: false, error: 'The default e-mail account cannot be deleted…' };

        const linkedTeamCount = await db.selectFrom(tTeams)
            .where(tTeams.teamEmailAccountId.equals(accountId)
                .and(tTeams.teamDeleted.isNull()))
            .selectCountAll()
            .executeSelectNoneOrOne();

        if (!!linkedTeamCount) {
            return {
                success: false,
                error: 'This e-mail account is still assigned to one or more teams…',
            };
        }

        const existingAddress = await db.selectFrom(tEmailAccounts)
            .where(tEmailAccounts.emailAccountId.equals(accountId)
                .and(tEmailAccounts.emailAccountDeleted.isNull()))
            .selectOneColumn(tEmailAccounts.emailAccountAddress)
            .executeSelectNoneOrOne();

        if (!existingAddress)
            return { success: false, error: 'The given e-mail account could not be found…' };

        const affectedRows = await db.update(tEmailAccounts)
            .set({
                emailAccountDeleted: db.currentZonedDateTime(),
            })
            .where(tEmailAccounts.emailAccountId.equals(accountId)
                .and(tEmailAccounts.emailAccountDeleted.isNull()))
            .executeUpdate();

        if (!affectedRows)
            return { success: false, error: 'Unable to delete the e-mail account…' };

        LogBuilder.for('DeleteEmailAddress')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                address: existingAddress,
            });

        invalidateCache('emailAccount', { accountId });

        return {
            success: true,
            redirect: '/admin/system/integrations/email',
        };
    });
}

/**
 * Zod type that describes the outgoing (SMTP) server configuration of an e-mail account.
 */
const kUpdateEmailAccountSmtpData = z.object({
    smtpHostname: z.string().trim().nonempty(),
    smtpPort: z.coerce.number().int().min(1).max(65535),
    smtpUsername: z.string().trim().nonempty(),
    smtpPassword: z.string().nonempty(),
});

/**
 * Server Action that updates the outgoing (SMTP) server configuration of the e-mail account
 * identified by `accountId`.
 */
export async function updateEmailAccountSmtp(accountId: number, formData: unknown) {
    return executeServerAction(formData, kUpdateEmailAccountSmtpData, async (data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.integrations');

        if (!Number.isSafeInteger(accountId))
            notFound();

        const existingAccount = await db.selectFrom(tEmailAccounts)
            .where(tEmailAccounts.emailAccountId.equals(accountId)
                .and(tEmailAccounts.emailAccountDeleted.isNull()))
            .select({
                address: tEmailAccounts.emailAccountAddress,
                hasSmtpPassword: tEmailAccounts.emailAccountSmtpPassword.notEquals(''),
            })
            .executeSelectNoneOrOne();

        if (!existingAccount)
            notFound();

        const passwordChanged = data.smtpPassword !== kMaskedSecret;
        if (!passwordChanged && !existingAccount.hasSmtpPassword)
            return { success: false, error: 'An outgoing (SMTP) password must be provided…' };

        const affectedRows = await db.update(tEmailAccounts)
            .set({
                emailAccountSmtpHostname: data.smtpHostname,
                emailAccountSmtpPort: data.smtpPort,
                emailAccountSmtpUsername: data.smtpUsername,
                emailAccountUpdated: db.currentZonedDateTime(),
            })
            .setIfValue({
                emailAccountSmtpPassword: passwordChanged ? data.smtpPassword : undefined,
            })
            .where(tEmailAccounts.emailAccountId.equals(accountId)
                .and(tEmailAccounts.emailAccountDeleted.isNull()))
            .executeUpdate();

        LogBuilder.for('UpdateEmailAddress')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                address: existingAccount.address,
            });

        if (affectedRows)
            invalidateCache('emailAccount', { accountId });

        return { success: true, refresh: true };
    });
}

/**
 * Server Action that verifies the outgoing (SMTP) server configuration of the e-mail account
 * identified by `accountId`.
 */
export async function checkEmailAccountSmtp(accountId: number, formData: unknown) {
    return executeServerAction(formData, kNoDataRequired, async (_data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.integrations');

        if (!Number.isSafeInteger(accountId))
            notFound();

        const client = await createSmtpClient(accountId);
        await client.verifyConfiguration();

        return { success: true };
    });
}

/**
 * Server Action that sends a test message from the e-mail account identified by `accountId` to the
 * signed-in user's e-mail address.
 */
export async function sendEmailAccountTestMessage(accountId: number, formData: unknown) {
    return executeServerAction(formData, kNoDataRequired, async (_data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.integrations');

        if (!Number.isSafeInteger(accountId))
            notFound();

        if (!props.user.username)
            return { success: false, error: 'Your e-mail address is not known.' };

        const message = new SmtpMessage()
            .setTo(props.user.username)
            .setSubject('Test message from the AnimeCon Volunteer Manager')
            .setText(`This is a test message initiated by ${props.user.name}.`);

        const client = await createSmtpClient(accountId);
        await client.sendMessage({
            sender: 'AnimeCon Volunteer Manager',
            sourceUser: props.user.id,
            targetUser: props.user.id,
            message,
        });

        return { success: true };
    });
}
