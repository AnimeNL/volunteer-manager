// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { Cache } from '@lib/cache';
import db, { tPermissions } from '@lib/database';

/**
 * Provides one-off initialisation of passkey-restricted permissions by fetching them from the
 * database and storing them in the Cache. Any further modifications will be synchronised in the
 * Cache directly.
 */
export async function initialisePasskeyPermissions(
    permissionsForTesting?: string[]): Promise<void>
{
    const permissions = permissionsForTesting ?? await db.selectFrom(tPermissions)
        .where(tPermissions.permissionRequirePasskey.equals(true))
        .selectOneColumn(tPermissions.permissionId)
        .executeSelectMany();

    Cache.getInstance('PasskeyPermissions').set(new Set(permissions));
}
