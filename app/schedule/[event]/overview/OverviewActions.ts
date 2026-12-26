// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { executeServerAction, kNoDataRequired } from '@lib/serverAction';
import { requireVolunteerAuthentication } from '@lib/auth';
import { writeUserSetting } from '@lib/UserSettings';

import { kDismissibleOverviewTileSettings } from '../Constants';

/** Identifier of an overview action tile that can be dismissed by the volunteer. */
export type DismissibleOverviewActionTileId = keyof typeof kDismissibleOverviewTileSettings;

const kDismissOverviewActionTileData = z.object({
    tile: z.enum([ 'hotel', 'ticket' ]),
});

async function setOverviewTileDismissed(
    tile: DismissibleOverviewActionTileId,
    dismissed: true | undefined)
{
    return executeServerAction({ tile }, kDismissOverviewActionTileData, async (data, props) => {
        await requireVolunteerAuthentication(props.authenticationContext);
        await writeUserSetting(
            props.user.id, kDismissibleOverviewTileSettings[data.tile], dismissed);
        return { success: true };
    });
}

/** Persists dismissal of a single pre-arrival tile (`hotel` or `ticket`). */
export async function dismissOverviewActionTile(tile: DismissibleOverviewActionTileId) {
    return setOverviewTileDismissed(tile, /* dismissed= */ true);
}

/** Restores a single dismissed pre-arrival tile (`hotel` or `ticket`). */
export async function restoreOverviewActionTile(tile: DismissibleOverviewActionTileId) {
    return setOverviewTileDismissed(tile, undefined);
}

/** Restores all dismissed pre-arrival tiles for the signed-in volunteer. */
export async function resetOverviewActionTiles() {
    return executeServerAction({}, kNoDataRequired, async (_data, props) => {
        await requireVolunteerAuthentication(props.authenticationContext);
        await Promise.all(Object.values(kDismissibleOverviewTileSettings).map(setting =>
            writeUserSetting(props.user.id, setting, undefined)));
        return { success: true };
    });
}
