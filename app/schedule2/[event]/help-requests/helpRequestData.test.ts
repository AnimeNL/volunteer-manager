// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Temporal } from '@lib/Temporal';
import { formatHelpRequestTarget, partitionHelpRequests, projectHelpRequestRow,
    type RawHelpRequestRow } from './helpRequestData';

import { kDisplayHelpRequestTarget } from '@lib/database/Types';

function makeZdt(iso: string): Temporal.ZonedDateTime {
    return Temporal.ZonedDateTime.from(iso);
}

describe('helpRequestData', () => {
    it('formats Nardo as Advice and preserves other target labels', () => {
        expect(formatHelpRequestTarget(kDisplayHelpRequestTarget.Nardo)).toBe('Advice');
        expect(formatHelpRequestTarget(kDisplayHelpRequestTarget.Crew)).toBe('Crew');
        expect(formatHelpRequestTarget(kDisplayHelpRequestTarget.Stewards)).toBe('Stewards');
    });

    it('projects pending, acknowledged, and closed requests with formatted durations', () => {
        const base: RawHelpRequestRow = {
            date: makeZdt('2026-06-06T12:00:00Z[UTC]'),
            display: 'Main Stage',
            id: 1,
            target: kDisplayHelpRequestTarget.Stewards,
        };

        const pending = projectHelpRequestRow(base, 'Europe/Amsterdam');
        expect(pending.status).toBe('pending');
        expect(pending.receivedTime).toBe('Sat, 14:00');
        expect(pending.displayTime).toBe('Sat, 14:00');
        expect(pending.acknowledgedDiff).toBeUndefined();

        const acked = projectHelpRequestRow({
            ...base,
            id: 2,
            acknowledgedBy: 'Sanne',
            acknowledgedDate: makeZdt('2026-06-06T12:02:00Z[UTC]'),
        }, 'Europe/Amsterdam');
        expect(acked.status).toBe('acknowledged');
        expect(acked.acknowledgedTime).toBe('Sat, 14:02');
        expect(acked.acknowledgedDiff).toBe('2 minutes');
        expect(acked.displayTime).toBe('Sat, 14:02');

        const closed = projectHelpRequestRow({
            ...base,
            id: 3,
            acknowledgedBy: 'Sanne',
            acknowledgedDate: makeZdt('2026-06-06T12:02:00Z[UTC]'),
            closedBy: 'Peter',
            closedDate: makeZdt('2026-06-06T12:07:00Z[UTC]'),
            closedReason: 'Resolved on site.',
        }, 'Europe/Amsterdam');
        expect(closed.status).toBe('closed');
        expect(closed.closedDiff).toBe('7 minutes');
        expect(closed.displayTime).toBe('Sat, 14:07');
        expect(closed.closedReason).toBe('Resolved on site.');

        const partitioned = partitionHelpRequests([ pending, acked, closed ]);
        expect(partitioned.active.map(r => r.id)).toEqual([ 1, 2 ]);
        expect(partitioned.closed.map(r => r.id)).toEqual([ 3 ]);
    });
});
