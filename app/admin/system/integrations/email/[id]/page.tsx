// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import { TextFieldElement } from '@proxy/react-hook-form-mui';

import EmailIcon from '@mui/icons-material/Email';
import Grid from '@mui/material/Grid';
import OutboxOutlinedIcon from '@mui/icons-material/OutboxOutlined';

import { AccountQuickActions } from './AccountQuickActions';
import { DeleteEmailAccountAction } from './DeleteEmailAccountAction';
import { FormGridSection } from '@app/admin/components/FormGridSection';
import { MaskedTextFieldElement } from '@app/admin/components/MaskedTextFieldElement';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { parseIdParam } from '@app/admin/lib/parseIdParam';
import { readSetting } from '@lib/Settings';
import { requireAuthentication } from '@lib/auth';
import db, { tEmailAccounts, tTeams } from '@lib/database';

import { kMaskedSecret } from '@app/admin/components/MaskedSecret';

import * as actions from '../EmailActions';

/**
 * Page that allows administrators to configure the outgoing (SMTP) server details of an individual
 * e-mail account.
 */
export default async function EmailAccountPage(
    props: PageProps<'/admin/system/integrations/email/[id]'>)
{
    const { access } = await requireAuthentication('system.integrations');
    const canRevealSecrets = access.can('root');

    const params = await props.params;

    const accountId = parseIdParam(params.id);

    const account = await db.selectFrom(tEmailAccounts)
        .where(tEmailAccounts.emailAccountId.equals(accountId))
            .and(tEmailAccounts.emailAccountDeleted.isNull())
        .select({
            id: tEmailAccounts.emailAccountId,
            address: tEmailAccounts.emailAccountAddress,
            smtpHostname: tEmailAccounts.emailAccountSmtpHostname,
            smtpPort: tEmailAccounts.emailAccountSmtpPort,
            smtpUsername: tEmailAccounts.emailAccountSmtpUsername,
            smtpPassword: tEmailAccounts.emailAccountSmtpPassword,
        })
        .executeSelectNoneOrOne();

    if (!account)
        notFound();

    const hasSmtpPassword = account.smtpPassword !== '';

    const defaultAccountId = await readSetting('integration-email-default-account-id') ?? 1;
    const linkedTeamCount = await db.selectFrom(tTeams)
        .where(tTeams.teamEmailAccountId.equals(account.id))
            .and(tTeams.teamDeleted.isNull())
        .selectCountAll()
        .executeSelectNoneOrOne();

    const isProtected = account.id === defaultAccountId || !!linkedTeamCount;

    const smtpDefaultValues = {
        smtpHostname: account.smtpHostname,
        smtpPort: account.smtpPort,
        smtpUsername: account.smtpUsername,
        smtpPassword: hasSmtpPassword ? kMaskedSecret : '',
    };

    const smtpConfigured = !!account.smtpHostname && hasSmtpPassword;

    const headerAction = (
        <DeleteEmailAccountAction action={ actions.deleteEmailAccount.bind(null, account.id) }
                                  address={account.address} disabled={isProtected} />
    );

    const updateSmtpFn = actions.updateEmailAccountSmtp.bind(null, account.id);
    const checkSmtpFn =
        smtpConfigured ? actions.checkEmailAccountSmtp.bind(null, account.id) : undefined;
    const sendTestMessageFn =
        smtpConfigured ? actions.sendEmailAccountTestMessage.bind(null, account.id) : undefined;

    return (
        <>
            <Section icon={ <EmailIcon color="primary" /> } title={account.address}
                     headerAction={headerAction}
                     breadcrumbs={[
                         { label: 'System', href: '/admin/system' },
                         { label: 'Integrations', href: '/admin/system/integrations' },
                         { label: 'E-mail accounts', href: '/admin/system/integrations/email' },
                         { label: account.address },
                     ]}>
                <SectionIntroduction>
                    Server configuration for this e-mail address.
                </SectionIntroduction>
            </Section>
            <FormGridSection icon={ <OutboxOutlinedIcon /> } title="Outgoing server (SMTP)"
                             back="Back to accounts" action={updateSmtpFn}
                             defaultValues={smtpDefaultValues}>
                <SectionIntroduction grid>
                    Required server details used for sending outbound e-mail messages.
                </SectionIntroduction>
                <Grid size={{ xs: 12, md: 9 }}>
                    <TextFieldElement name="smtpHostname" label="SMTP hostname" fullWidth
                                      size="small" required placeholder="smtp.sendgrid.net" />
                </Grid>
                <Grid size={{ xs: 12, md: 3 }}>
                    <TextFieldElement name="smtpPort" label="Port" type="number" fullWidth
                                      size="small" required placeholder="587" />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <TextFieldElement name="smtpUsername" label="Username" fullWidth size="small"
                                      required autoComplete="off" placeholder="apikey" />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <MaskedTextFieldElement
                        name="smtpPassword" label="Password" type="password" fullWidth size="small"
                        required autoComplete="new-password" placeholder="Password / API key"
                        secretValue={
                            canRevealSecrets ? (account.smtpPassword || undefined) : undefined
                        } />
                </Grid>
            </FormGridSection>
            <Section noHeader>
                <AccountQuickActions checkSmtpFn={checkSmtpFn}
                                     sendTestMessageFn={sendTestMessageFn} />
            </Section>
        </>
    );
}

export const generateMetadata =
    createGenerateMetadataFn({ emailAccount: 'id' }, 'E-mail accounts', 'Integrations', 'System');
