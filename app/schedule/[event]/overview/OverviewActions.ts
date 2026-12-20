// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { executeServerAction, kNoDataRequired } from '@lib/serverAction';
import { requireVolunteerAuthentication } from '@lib/auth';
import { writeUserSetting } from '@lib/UserSettings';

import { kHideArrivalCardSetting } from '../Constants';

/**
 * Server Action persisting dismissal of the pre-arrival card (Ticket and Hotel) for the signed-in
 * volunteer.
 */
export async function dismissOverviewArrivalCard() {
    return executeServerAction({}, kNoDataRequired, async (_data, props) => {
        await requireVolunteerAuthentication(props.authenticationContext);
        await writeUserSetting(props.user.id, kHideArrivalCardSetting, /* hidden= */ true);

        return { success: true };
    });
}

/**
 * Server Action restoring the dismissed pre-arrival card for the signed-in volunteer.
 */
export async function resetOverviewArrivalCard() {
    return executeServerAction({}, kNoDataRequired, async (_data, props) => {
        await requireVolunteerAuthentication(props.authenticationContext);
        await writeUserSetting(props.user.id, kHideArrivalCardSetting, undefined);

        return { success: true };
    });
}
