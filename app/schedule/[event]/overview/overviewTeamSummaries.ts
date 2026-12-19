// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventTeam } from '@lib/event';

/**
 * Per-team volunteer count summary rendered as right-hand pills in `<OverviewExpandableCard>`.
 */
export interface OverviewTeamSummary {
    colourDark: string;
    colourLight: string;
    count: number;
    name: string;
}

/**
 * Projects `teams` with positive entries in `counts` into ordered `OverviewTeamSummary` pills.
 */
export function buildOverviewTeamSummaries(
    teams: readonly EventTeam[], counts: ReadonlyMap<number, number>): OverviewTeamSummary[]
{
    const summaries: OverviewTeamSummary[] = [];
    for (const team of teams) {
        const count = counts.get(team.id);
        if (count) {
            summaries.push({
                colourDark: team.colourDark,
                colourLight: team.colourLight,
                count,
                name: team.name,
            });
        }
    }

    return summaries;
}
