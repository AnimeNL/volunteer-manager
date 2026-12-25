// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { executeServerAction } from '@lib/serverAction';
import { requireVolunteerAuthentication } from '@lib/auth';
import { writeUserSetting } from '@lib/UserSettings';

/**
 * Zod schema describing the data accepted by `updateEventsView`.
 */
const kUpdateEventsViewData = z.object({
    view: z.enum([ 'areas', 'program' ]),
});

/**
 * Server Action persisting the volunteer's preferred Events view (`program` or `areas`).
 */
export async function updateEventsView(view: 'areas' | 'program') {
    return executeServerAction({ view }, kUpdateEventsViewData, async (data, props) => {
        await requireVolunteerAuthentication(props.authenticationContext);
        await writeUserSetting(props.user.id, 'user-schedule-events-view', data.view);

        return { success: true };
    });
}
