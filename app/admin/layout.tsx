// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import { AdminClientProviders } from './AdminClientProviders';
import { Cache } from '@lib/cache';
import { MuiLicense } from '../components/MuiLicense';
import { ResponsiveLayout } from './layout/ResponsiveLayout';
import { checkPermission } from '@lib/auth/access';
import { computePalette } from './layout/ThemeUtilities';
import { determineEnvironment } from '@lib/Environment';
import { getBuildHash } from '@lib/BuildHash';
import { readSetting } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';
import { requireAuthentication } from '@lib/auth';
import db, { tEvents } from '@lib/database';

import { kDashboardPermissions } from './organisation/dashboard/DashboardPermissions';
import { kAnyTeam } from '@lib/auth/access';

/**
 * Opt the administration subtree out of Cache Components instant-navigation validation.
 */
export const instant = false;

/**
 * Layout of the administration section of the Volunteer Manager. The layout is the same for every
 * (signed in) user, although the available options will depend on the user's access level.
 */
export default async function RootAdminLayout(props: LayoutProps<'/admin'>) {
    const { access, user } = await requireAuthentication();

    const environment = await determineEnvironment();
    if (!environment)
        notFound();

    const unfilteredEvents =
        await Cache.getInstance('AdminNavigationActiveEvents').getOrInsert(async () => {
            return await db.selectFrom(tEvents)
                .where(tEvents.eventHidden.equals(false))
                .select({
                    concluded: tEvents.eventEndTime.lessOrEqual(db.currentZonedDateTime()),
                    label: tEvents.eventShortName,
                    slug: tEvents.eventSlug,
                })
                .orderBy(tEvents.eventEndTime, 'desc')
                .executeSelectMany();
        });

    const events = unfilteredEvents!.filter(event =>
        access.can('event.visible', { event: event.slug, team: kAnyTeam }))

    const userSettings =
        await readUserSettings(user.id, [ 'admin-theme-color' ], /* disableFallback= */ true);

    const themeColor = userSettings['admin-theme-color'] ?? await readSetting('theme-color');

    const enableOrganisation = checkPermission(access, kDashboardPermissions);

    const palette = computePalette(themeColor || '#2196f3');

    return (
        <>
            <MuiLicense />
            <AdminClientProviders
                palette={palette}
                context={{
                    allowSilentMutations: access.can('organisation.silent'),
                    buildHash: getBuildHash(),
                    canAccessAccounts: access.can('organisation.accounts', 'read'),
                }}>

                <ResponsiveLayout
                    menu={props.menu}
                    slotProps={{
                        sidebar: {
                            enableOrganisation,
                            events
                        }
                    }}>
                    {props.children}
                </ResponsiveLayout>

            </AdminClientProviders>
        </>
    );
}
