// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import GppMaybeIcon from '@mui/icons-material/GppMaybe';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { DashboardCard } from './DashboardCard';
import db, { tPermissions } from '@lib/database';

/**
 * Props accepted by the <PasskeyWarningCard> component.
 */
interface PasskeyWarningCardProps {
    /**
     * Identifiers of permissions omitted because the current session did not use a passkey.
     */
    omittedPermissions: string[];
}

/**
 * The <PasskeyWarningCard> warns administrators when their current session was not authenticated
 * with a passkey and therefore omits one or more passkey-restricted permissions.
 */
export async function PasskeyWarningCard(props: PasskeyWarningCardProps) {
    const permissions = await db.selectFrom(tPermissions)
        .where(tPermissions.permissionId.in(props.omittedPermissions))
        .select({
            id: tPermissions.permissionId,
            name: tPermissions.permissionName,
        })
        .orderBy(tPermissions.permissionName, 'asc')
        .executeSelectMany();

    const nameMap = new Map(permissions.map(p => [ p.id, p.name ]));
    const displayEntries = props.omittedPermissions
        .map(id => ({ id, label: nameMap.get(id) || id }))
        .sort((lhs, rhs) => lhs.label.localeCompare(rhs.label));

    return (
        <DashboardCard sx={{ border: '1px solid', borderColor: 'error.dark', overflow: 'hidden' }}>
            <Stack direction="row" spacing={1.5} sx={{
                       alignItems: 'center',
                       bgcolor: 'error.dark',
                       color: 'error.contrastText',
                       justifyContent: 'space-between',
                       px: 2,
                       py: 1.25,
                   }}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <GppMaybeIcon />
                    <Typography noWrap variant="h6">
                        Restricted session
                    </Typography>
                </Stack>
                <Typography variant="caption" sx={{
                                bgcolor: 'rgba(0, 0, 0, 0.24)',
                                borderRadius: 1,
                                flexShrink: 0,
                                fontWeight: 600,
                                px: 1,
                                py: 0.25,
                            }}>
                    {displayEntries.length} omitted
                </Typography>
            </Stack>
            <Stack spacing={1.5} sx={{ bgcolor: 'rgba(211, 47, 47, 0.08)', px: 2, py: 1.75 }}>
                <Typography variant="body2" color="text.secondary">
                    You signed in without a passkey, so these permissions are omitted. Sign out and
                    sign back in with a passkey to restore full access.
                </Typography>
                <Box sx={{
                         display: 'grid',
                         gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                         columnGap: 2,
                         rowGap: 0.75,
                     }}>
                    { displayEntries.map(({ id, label }) => (
                        <Stack key={id} direction="row" spacing={0.75}
                               sx={{ alignItems: 'center', minWidth: 0 }}>
                            <LockOutlinedIcon color="error" sx={{ flexShrink: 0, fontSize: 15 }} />
                            <Typography variant="body2" noWrap>
                                {label}
                            </Typography>
                        </Stack>
                    )) }
                </Box>
            </Stack>
        </DashboardCard>
    );
}
