// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { AccessControl } from '@lib/auth/access';
import db, { tUsers } from '@lib/database';

/**
 * Determines whether `adminAccess` is allowed to manage `targetUserId`. Non-root administrators
 * cannot modify, reset credentials for, revoke sessions of, or impersonate `root` accounts.
 * Returns `undefined` when the target user does not exist.
 */
export async function canManageTargetAccount(
    adminAccess: AccessControl, targetUserId: number): Promise<boolean | undefined>
{
    if (adminAccess.can('root'))
        return true;

    const targetAccessInfo = await db.selectFrom(tUsers)
        .where(tUsers.userId.equals(targetUserId))
        .select({
            grants: tUsers.permissionsGrants,
            revokes: tUsers.permissionsRevokes,
            events: tUsers.permissionsEvents,
            teams: tUsers.permissionsTeams,
        })
        .executeSelectNoneOrOne();

    if (!targetAccessInfo)
        return undefined;

    return !new AccessControl(targetAccessInfo).can('root');
}
