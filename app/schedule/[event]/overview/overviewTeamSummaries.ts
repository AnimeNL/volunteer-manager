// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventTeam } from '@lib/event';

/** Per-team volunteer count summary rendered as right-hand pills in `<OverviewExpandableCard>`. */
export interface OverviewTeamSummary {
    colourDark: string;
    colourLight: string;
    count: number;
    name: string;
}

/** Projects `teams` appearing in `teamIds` into ordered count summaries. */
export function buildOverviewTeamSummaries(
    teams: readonly EventTeam[], teamIds: Iterable<number>): OverviewTeamSummary[]
{
    const counts = new Map<number, number>();
    for (const teamId of teamIds)
        counts.set(teamId, (counts.get(teamId) ?? 0) + 1);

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
