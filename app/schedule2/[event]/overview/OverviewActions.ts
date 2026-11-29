// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { executeServerAction } from '@lib/serverAction';
import { requireVolunteerAuthentication } from '@lib/auth';
import { writeUserSetting, writeUserSettings } from '@lib/UserSettings';

/**
 * Maps dismissible overview action tiles to their backing user settings.
 */
const kOverviewActionTileSettings = {
    feedback: 'user-schedule-hide-feedback-tile',
    hotel: 'user-schedule-hide-hotel-tile',
    knowledge: 'user-schedule-hide-knowledge-tile',
    ticket: 'user-schedule-hide-ticket-tile',
} as const;

/**
 * Identifier of a dismissible action tile on the schedule overview page.
 */
export type DismissibleOverviewActionTileId = keyof typeof kOverviewActionTileSettings;

/**
 * Zod schema describing the data accepted by `dismissOverviewActionTile`.
 */
const kDismissOverviewActionTileData = z.object({
    tile: z.enum(
        Object.keys(kOverviewActionTileSettings) as [
            DismissibleOverviewActionTileId,
            ...DismissibleOverviewActionTileId[],
        ]),
});

/**
 * Server Action persisting dismissal of a single overview action tile for the signed-in volunteer.
 */
export async function dismissOverviewActionTile(tile: DismissibleOverviewActionTileId) {
    return executeServerAction(
        { tile }, kDismissOverviewActionTileData, async (data, props) =>
    {
        await requireVolunteerAuthentication(props.authenticationContext);
        await writeUserSetting(
            props.user.id, kOverviewActionTileSettings[data.tile], /* hidden= */ true);

        return { success: true };
    });
}

/**
 * Zod schema describing the data accepted by `resetOverviewActionTiles`.
 */
const kResetOverviewActionTilesData = z.object({});

/**
 * Server Action clearing all overview action tile dismissal settings for the signed-in volunteer.
 */
export async function resetOverviewActionTiles() {
    return executeServerAction({}, kResetOverviewActionTilesData, async (_data, props) => {
        await requireVolunteerAuthentication(props.authenticationContext);

        const settings = Object.fromEntries(
            Object.values(kOverviewActionTileSettings).map(setting => [ setting, undefined ]),
        ) as Record<
            (typeof kOverviewActionTileSettings)[DismissibleOverviewActionTileId],
            undefined
        >;

        await writeUserSettings(props.user.id, settings);
        return { success: true };
    });
}
