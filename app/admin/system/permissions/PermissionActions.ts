// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { AccessControl } from '@lib/auth/access';
import { Cache, invalidateCache } from '@lib/cache';
import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { requireAuthenticationContext } from '@lib/auth';
import { toPermissionList, validatePermissionRestrictions } from './toPermissionList';
import db, { tPermissionsRoles, tUsers } from '@lib/database';

import { kAnyEvent, kAnyTeam } from '@lib/auth/access';

/**
 * Recursively expands all permissions granted by `role`, following any nested role references while
 * guarding against cycles.
 */
function expandRoleGrants(
    role: string, knownRoles: ReadonlyMap<string, string[]>, visited = new Set<string>()): string[]
{
    if (visited.has(role))
        return [];

    visited.add(role);

    const expanded: string[] = [];
    for (const grant of knownRoles.get(role) ?? []) {
        if (knownRoles.has(grant))
            expanded.push(...expandRoleGrants(grant, knownRoles, visited));
        else
            expanded.push(grant);
    }

    return expanded;
}

/**
 * Data associated with an account permission update.
 */
const kAccountPermissionData = z.object({
    grants: z.any(),
    revokes: z.any(),
    events: z.array(z.string()),
    teams: z.array(z.string()),
    roles: z.array(z.string()).default([]),
});

/**
 * Server Action called when account permissions are being updated.
 */
export async function updateAccountPermissions(userId: number, formData: unknown) {
    return executeServerAction(formData, kAccountPermissionData, async (data) => {
        const { access, user } = await requireAuthenticationContext(
            'system.permissions', { bypassCache: true });

        const existingAccessInfo = await db.selectFrom(tUsers)
            .where(tUsers.userId.equals(userId))
            .select({
                id: tUsers.userId,  // to ensure that an object is returned

                grants: tUsers.permissionsGrants,
                revokes: tUsers.permissionsRevokes,
                events: tUsers.permissionsEvents,
                teams: tUsers.permissionsTeams,
            })
            .executeSelectNoneOrOne();

        if (!existingAccessInfo)
            notFound();

        const existingAccess = new AccessControl(existingAccessInfo);
        if (existingAccess.can('root') && !access.can('root'))
            return { success: false, error: 'You are not allowed to update these permissions…' };

        const availableRoles = await db.selectFrom(tPermissionsRoles)
            .where(tPermissionsRoles.permissionRoleId.notEquals('root'))
            .select({
                id: tPermissionsRoles.permissionRoleId,
                grants: tPermissionsRoles.permissionRoleGrants,
            })
            .executeSelectMany();

        const knownRoles = new Map<string, string[]>();
        for (const role of availableRoles) {
            knownRoles.set(
                role.id,
                role.grants ? role.grants.split(',').map(g => g.trim()).filter(Boolean) : []);
        }
        knownRoles.set('root', [ 'root' ]);

        const existingGrants = new Set(
            existingAccessInfo.grants
                ? existingAccessInfo.grants.split(',').map(g => g.trim()).filter(Boolean)
                : []);

        for (const role of data.roles) {
            const roleGrants = knownRoles.get(role);
            if (!roleGrants)
                return { success: false, error: `Unknown permission role: "${role}"` };

            if (!access.can('root') && !existingGrants.has(role)) {
                if (role === 'root' && !existingAccess.can('root')) {
                    return {
                        success: false,
                        error: 'You are not allowed to assign the "root" role…',
                    };
                }

                try {
                    validatePermissionRestrictions(
                        expandRoleGrants(role, knownRoles), access, existingAccess);
                } catch (error: any) {
                    return { success: false, error: error.message };
                }
            }
        }

        let grants: string | null = null;
        let revokes: string | null = null;

        try {
            if (!!data.grants)
                grants = toPermissionList(data.grants, access, existingAccess);

            if (!!data.revokes)
                revokes = toPermissionList(data.revokes, access, existingAccess);

        } catch (error: any) {
            return { success: false, error: error.message };
        }

        const grantList = new Set([
            ...data.roles,
            ...(grants ? grants.split(',') : []),
        ]);

        const finalGrants = grantList.size > 0 ? [ ...grantList ].join(',') : null;

        let events: string | null = null;
        if (data.events.length > 0)
            events = data.events.includes(kAnyEvent) ? kAnyEvent : data.events.join(',');

        let teams: string | null = null;
        if (data.teams.length > 0)
            teams = data.teams.includes(kAnyTeam) ? kAnyTeam : data.teams.join(',');

        const affectedRows = await db.update(tUsers)
            .set({
                permissionsGrants: finalGrants,
                permissionsRevokes: revokes,
                permissionsEvents: events,
                permissionsTeams: teams,
            })
            .where(tUsers.userId.equals(userId))
            .executeUpdate();

        if (affectedRows)
            invalidateCache('user.auth', { userId });

        LogBuilder.for('AdminUpdatePermission')
            .withCondition(!!affectedRows)
            .withInitiatorUser(user)
            .withAffectedUser(userId)
            .withSeverity('Warning')
            .withDiff({
                grants: {
                    before: existingAccessInfo.grants || '',
                    after: finalGrants || '',
                },
                revokes: {
                    before: existingAccessInfo.revokes || '',
                    after: revokes || '',
                },
                events: {
                    before: existingAccessInfo.events || '',
                    after: events || '',
                },
                teams: {
                    before: existingAccessInfo.teams || '',
                    after: teams || '',
                },
            })
            .record();

        return {
            success: true,
            refresh: true,
        };
    });
}

/**
 * Data associated with a role permission update.
 */
const kRolePermissionData = z.object({
    grants: z.any(),
    revokes: z.any(),
});

/**
 * Server Action called when role permissions are being updated.
 */
export async function updateRolePermissions(roleId: string, formData: unknown) {
    return executeServerAction(formData, kRolePermissionData, async (data) => {
        const { access, user } = await requireAuthenticationContext(
            'system.permissions', { bypassCache: true });

        if (roleId === 'root')
            return { success: false, error: 'The root role cannot be modified' };

        const existingRoleInfo = await db.selectFrom(tPermissionsRoles)
            .where(tPermissionsRoles.permissionRoleId.equals(roleId))
            .select({
                id: tPermissionsRoles.permissionRoleId,
                grants: tPermissionsRoles.permissionRoleGrants,
                revokes: tPermissionsRoles.permissionRoleRevokes,
            })
            .executeSelectNoneOrOne();

        if (!existingRoleInfo)
            notFound();

        const existingAccess = new AccessControl(existingRoleInfo);
        if (existingAccess.can('root') && !access.can('root'))
            return { success: false, error: 'You are not allowed to update these permissions…' };

        let grants: string | null = null;
        let revokes: string | null = null;

        try {
            if (!!data.grants)
                grants = toPermissionList(data.grants, access, existingAccess);

            if (!!data.revokes)
                revokes = toPermissionList(data.revokes, access, existingAccess);

        } catch (error: any) {
            return { success: false, error: error.message };
        }

        const affectedRows = await db.update(tPermissionsRoles)
            .set({
                permissionRoleGrants: grants,
                permissionRoleRevokes: revokes,
            })
            .where(tPermissionsRoles.permissionRoleId.equals(roleId))
            .executeUpdate();

        Cache.getInstance('PermissionRoles').set(roleId, {
            grants: grants?.split(',') || [ /* no grants */ ],
            revokes: revokes?.split(',') || [ /* no revokes */ ],
        });
        invalidateCache('permissionRole', { roleId });

        LogBuilder.for('UpdateRolePermissions')
            .withCondition(!!affectedRows)
            .withInitiatorUser(user)
            .withSeverity('Warning')
            .withDiff({
                grants: {
                    before: existingRoleInfo.grants || '',
                    after: grants || '',
                },
                revokes: {
                    before: existingRoleInfo.revokes || '',
                    after: revokes || '',
                },
            })
            .record({
                role: roleId,
            });

        return {
            success: true,
            refresh: true,
        };
    });
}
