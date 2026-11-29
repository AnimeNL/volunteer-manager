// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import db, { tNardo } from '@lib/database';

/**
 * Request-cached query selecting a single visible piece of Del a Rie Advies, deterministically
 * rotated every `timeLimitMinutes` minutes.
 */
const loadNardoAdvice = cache(
    async (timeLimitMinutes: number): Promise<string | undefined> => {
        const timeLimitSeconds = Math.max(1, timeLimitMinutes) * 60;
        const seedBase = Math.round(Temporal.Now.instant().epochMilliseconds / 1000);
        const seed = Math.round(seedBase / timeLimitSeconds) * timeLimitSeconds;

        return await db.selectFrom(tNardo)
            .where(tNardo.nardoVisible.equals(/* true= */ 1))
            .selectOneColumn(tNardo.nardoAdvice)
            .orderBy(db.rawFragment`rand(${db.const(seed, 'int')})`)
            .limit(1)
            .executeSelectNoneOrOne() ?? undefined;
    });

/**
 * Returns the active piece of Del a Rie Advies for the current time window, or `undefined` when
 * no visible advice entries exist.
 */
export async function getNardoAdvice(timeLimitMinutes: number): Promise<string | undefined> {
    return loadNardoAdvice(timeLimitMinutes);
}
