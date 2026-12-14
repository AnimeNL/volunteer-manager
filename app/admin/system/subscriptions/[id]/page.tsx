// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import { ToggleButtonGroupElement } from '@app/components/proxy/react-hook-form-mui';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import MailOutlinedIcon from '@mui/icons-material/MailOutlined';
import StreamIcon from '@mui/icons-material/Stream';
import TextsmsOutlinedIcon from '@mui/icons-material/TextsmsOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import { FormGrid } from '@components/FormGrid';
import { InlineAccountLink } from '@app/admin/components/InlineAccountLink';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { SubscriptionTypeIcon } from './SubscriptionTypeIcon';
import { TeamSubscriptionGroup } from './TeamSubscriptionGroup';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { getSubscriptionTypes, type SubscriptionTypeInfo } from '../getSubscriptionTypes';
import { parseIdParam } from '@app/admin/lib/parseIdParam';
import { requireAuthentication } from '@lib/auth';
import db, { tSubscriptions, tUsers } from '@lib/database';

import { kSubscriptionType } from '@lib/database';

import { updateSubscriptions } from '../SubscriptionActions';

/**
 * Available channels for subscriptions to be delivered through.
 */
const kChannelOptions = [
    {
        id: 'email',
        label: <MailOutlinedIcon fontSize="small" />,
    },
    {
        id: 'sms',
        label: <TextsmsOutlinedIcon fontSize="small" />,
    },
    {
        id: 'whatsapp',
        label: <WhatsAppIcon fontSize="small" />,
    },
];

/**
 * Page that allows the subscriptions active for a singular account to be viewed and adjusted.
 */
export default async function AccountSubscriptionPage(
    props: PageProps<'/admin/system/subscriptions/[id]'>)
{
    await requireAuthentication('system.subscriptions.management');

    const params = await props.params;

    const userId = parseIdParam(params.id);

    const subscriptionsJoin = tSubscriptions.forUseInLeftJoin();

    const user = await db.selectFrom(tUsers)
        .leftJoin(subscriptionsJoin)
            .on(subscriptionsJoin.subscriptionUserId.equals(tUsers.userId))
        .where(tUsers.userId.equals(userId))
        .select({
            id: tUsers.userId,
            name: tUsers.name,
            firstName: tUsers.displayName.valueWhenNull(tUsers.firstName),
            email: tUsers.username,
            phoneNumber: tUsers.phoneNumber,

            subscriptions: db.aggregateAsArray({
                type: subscriptionsJoin.subscriptionType,
                typeId: subscriptionsJoin.subscriptionTypeId,
                channels: {
                    email: subscriptionsJoin.subscriptionChannelEmail.equals(/* true= */ 1),
                    sms: subscriptionsJoin.subscriptionChannelSms.equals(/* true= */ 1),
                    whatsapp: subscriptionsJoin.subscriptionChannelWhatsapp.equals(/* true= */ 1),
                },
            }),
        })
        .groupBy(tUsers.userId)
        .executeSelectNoneOrOne();

    if (!user)
        notFound();

    const subscriptionTypes = await getSubscriptionTypes();
    const subscriptionTypeIds = new Set<string>();

    let hasEmailSubscription = false;
    let hasPhoneNumberSubscription = false;

    const defaultValues: Record<string, string[]> = { /* none yet */ };
    for (const subscription of user.subscriptions) {
        let type: string;
        switch (subscription.type) {
            case kSubscriptionType.Application:
            case kSubscriptionType.Help:
            case kSubscriptionType.Incident:
            case kSubscriptionType.ShiftOffer:
                type = `${subscription.type}/${subscription.typeId}`;
                break;

            case kSubscriptionType.Registration:
            case kSubscriptionType.Test:
                type = `${subscription.type}`;
                break;
        }

        subscriptionTypeIds.add(type);

        const values: string[] = [ /* none yet */ ];
        for (const [ channel, enabled ] of Object.entries(subscription.channels || [])) {
            if (!enabled)
                continue;

            switch (channel) {
                case 'email':
                    hasEmailSubscription = true;
                    break;

                case 'sms':
                case 'whatsapp':
                    hasPhoneNumberSubscription = true;
                    break;

                default:
                    throw new Error(`Unrecognised subscription channel found: ${channel}`);
            }

            values.push(channel);
        }

        defaultValues[type] = values;
    }

    const serverAction = updateSubscriptions.bind(null, user.id);

    const generalSubscriptions: SubscriptionTypeInfo[] = [];
    const teamGroupMap = new Map<number, {
        id: number;
        name: string;
        subscriptions: SubscriptionTypeInfo[];
    }>();

    for (const subscriptionType of subscriptionTypes) {
        if (!subscriptionType.team) {
            generalSubscriptions.push(subscriptionType);
            continue;
        }

        let group = teamGroupMap.get(subscriptionType.team.id);
        if (!group) {
            group = {
                id: subscriptionType.team.id,
                name: subscriptionType.team.name,
                subscriptions: [],
            };
            teamGroupMap.set(subscriptionType.team.id, group);
        }

        group.subscriptions.push(subscriptionType);
    }

    const teamGroups = [ ...teamGroupMap.values() ].sort(
        (lhs, rhs) => lhs.name.localeCompare(rhs.name));

    const renderSubscriptionItem = (
        subscriptionType: SubscriptionTypeInfo, divider: boolean, nested: boolean) => (
        <ListItem key={subscriptionType.id} disableGutters divider={divider}
                  sx={ nested ? { pl: 7 } : undefined }>
            <ListItemIcon sx={ nested ? { minWidth: 44 } : undefined }>
                <SubscriptionTypeIcon Icon={subscriptionType.Icon} name={subscriptionType.id} />
            </ListItemIcon>
            <ListItemText primary={ nested
                              ? (subscriptionType.shortLabel ?? subscriptionType.label)
                              : subscriptionType.label }
                          secondary={subscriptionType.description}
                          slotProps={{
                              primary: { noWrap: true, variant: 'body2' },
                              secondary: { noWrap: true, variant: 'body2' },
                          }} />
            <Box sx={{ ml: 2 }}>
                <ToggleButtonGroupElement name={subscriptionType.id}
                                          options={kChannelOptions}
                                          color="primary" size="small" />
            </Box>
        </ListItem>
    );

    return (
        <>
            <Section icon={ <StreamIcon color="primary" /> }
                     title={`Subscriptions for ${user.firstName}`}
                     breadcrumbs={[
                         { label: 'Communication', href: '/admin/system/communication' },
                         { label: 'Subscriptions', href: '/admin/system/subscriptions' },
                         { label: user.firstName },
                     ]}>
                <SectionIntroduction>
                    Subscriptions available for <InlineAccountLink user={user} /> over e-mail, SMS
                    or WhatsApp.
                </SectionIntroduction>
            </Section>
            <Box sx={{ pb: 2 }}>
                <FormGrid action={serverAction} defaultValues={defaultValues}>
                { (!user.email && hasEmailSubscription) &&
                    <Grid size={{ xs: 12 }}>
                        <Alert severity="error">
                            {user.firstName} has subscriptions to their e-mail address, but we
                            don't have their address on file.
                        </Alert>
                    </Grid> }
                { (!user.phoneNumber && hasPhoneNumberSubscription) &&
                    <Grid size={{ xs: 12 }}>
                        <Alert severity="error">
                            {user.firstName} has subscriptions to their phone number, but we
                            don't have their number on file.
                        </Alert>
                    </Grid> }
                <Grid size={{ xs: 12 }}>
                    <Section title="General subscriptions">
                        <List disablePadding sx={{ mb: '-16px !important', mt: '8px !important' }}>
                            { generalSubscriptions.map((subscriptionType, index) =>
                                renderSubscriptionItem(
                                    subscriptionType,
                                    index < generalSubscriptions.length - 1,
                                    /* nested= */ false)) }
                        </List>
                    </Section>
                </Grid>
                <Grid size={{ xs: 12 }}>
                    <Section title="Team subscriptions">
                        <List disablePadding sx={{ mb: '-16px !important', mt: '8px !important' }}>
                            { teamGroups.map((group, index) =>
                                <TeamSubscriptionGroup
                                    key={group.id}
                                    teamName={group.name}
                                    items={group.subscriptions.map(subscription => ({
                                        id: subscription.id,
                                        label: subscription.shortLabel ?? subscription.label,
                                    }))}
                                    divider={ index < teamGroups.length - 1 }>
                                    <List disablePadding>
                                        { group.subscriptions.map((subscription, subIndex) =>
                                            renderSubscriptionItem(
                                                subscription,
                                                subIndex < group.subscriptions.length - 1,
                                                /* nested= */ true)) }
                                    </List>
                                </TeamSubscriptionGroup>) }
                        </List>
                    </Section>
                </Grid>
                </FormGrid>
            </Box>
        </>
    );
}

export const generateMetadata =
    createGenerateMetadataFn({ user: 'id' }, 'Subscriptions', 'Communication');
