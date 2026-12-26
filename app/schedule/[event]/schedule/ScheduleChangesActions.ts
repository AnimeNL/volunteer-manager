// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { ScheduleChangeTracker } from './ScheduleChangeTracker';
import { executeServerAction } from '@lib/serverAction';
import { requireScheduleAccess } from '../lib/access';

const kAcknowledgeScheduleChangesData = z.object({
    event: z.string().nonempty(),
});

/**
 * Advances the signed-in volunteer's schedule-change acknowledgement watermark to wall-clock time.
 */
export async function acknowledgeScheduleChanges(formData: unknown) {
    return executeServerAction(
        formData, kAcknowledgeScheduleChangesData, async (data, props) =>
    {
        const context = await requireScheduleAccess(props.authenticationContext, data.event);
        await new ScheduleChangeTracker(context).acknowledge();
        return { success: true };
    });
}
