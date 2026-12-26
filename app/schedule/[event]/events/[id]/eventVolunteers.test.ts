// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventVolunteerShift } from './eventVolunteers';
import { selectEventVolunteerWindow, sortEventVolunteerShifts } from './eventVolunteers';

function makeShift(
    id: number,
    startMs = id * 3600_000,
    endMs = startMs + 3600_000,
    state: EventVolunteerShift['state'] = 'default',
    isOwnTeam = true): EventVolunteerShift
{
    return {
        endMs,
        isOwnTeam,
        id,
        name: `Volunteer ${String(id).padStart(2, '0')}`,
        startMs,
        state,
        time: 'Sunday, 10:00–11:00',
    };
}

describe('eventVolunteers', () => {
    it('prioritises active own-team shifts over other active, upcoming, and past shifts', () => {
        const shifts = sortEventVolunteerShifts([
            makeShift(1, 100, 200, 'past'),
            makeShift(2, 200, 300, 'past'),
            makeShift(3, 300, 400, 'past'),
            makeShift(4, 400, 500, 'past'),
            makeShift(5, 500, 700, 'active', /* isOwnTeam= */ false),
            makeShift(6, 500, 700, 'active'),
            makeShift(7, 550, 750, 'active'),
            makeShift(8, 700, 800),
            makeShift(9, 800, 900),
            makeShift(10, 900, 1000),
            makeShift(11, 1000, 1100),
            makeShift(12, 1100, 1200),
            makeShift(13, 1200, 1300),
        ]);

        // With maxFocused = 5: picks 2 active own (6, 7), 1 active other (5), 2 soonest upcoming (8, 9)
        const focused = selectEventVolunteerWindow(shifts, /* expanded= */ false, 5);
        expect(focused.hasOverflow).toBe(true);
        // Rendered in chronological order (own team breaks ties at startMs=500)
        expect(focused.visible.map(s => s.id)).toEqual([ 6, 5, 7, 8, 9 ]);
        expect(focused.hiddenEarlier).toBe(4);
        expect(focused.hiddenLater).toBe(4);
        expect(focused.hiddenActive).toBe(0);
        expect(focused.totalHidden).toBe(8);

        // Expanding returns all 13 shifts chronologically
        const expanded = selectEventVolunteerWindow(shifts, /* expanded= */ true, 5);
        expect(expanded.hasOverflow).toBe(true);
        expect(expanded.totalHidden).toBe(0);
        expect(expanded.visible).toHaveLength(13);
    });

    it('biases own-team active volunteers when more than maxFocused shifts are active', () => {
        const shifts = sortEventVolunteerShifts([
            makeShift(1, 500, 700, 'active', /* isOwnTeam= */ false),
            makeShift(2, 510, 710, 'active'),
            makeShift(3, 520, 720, 'active', /* isOwnTeam= */ false),
            makeShift(4, 530, 730, 'active'),
            makeShift(5, 540, 740, 'active'),
        ]);

        // maxFocused = 3 should select all 3 own-team active shifts (2, 4, 5)
        const focused = selectEventVolunteerWindow(shifts, /* expanded= */ false, 3);
        expect(focused.visible.map(s => s.id)).toEqual([ 2, 4, 5 ]);
        expect(focused.hiddenEarlier).toBe(1); // id 1
        expect(focused.hiddenActive).toBe(1);  // id 3 between 2 and 4
        expect(focused.hiddenLater).toBe(0);
    });

    it('selects the most recent past shifts when all shifts have finished', () => {
        const shifts = sortEventVolunteerShifts([
            makeShift(1, 100, 200, 'past'),
            makeShift(2, 200, 300, 'past'),
            makeShift(3, 300, 400, 'past'),
            makeShift(4, 400, 500, 'past'),
            makeShift(5, 500, 600, 'past'),
        ]);

        const focused = selectEventVolunteerWindow(shifts, /* expanded= */ false, 3);
        expect(focused.visible.map(s => s.id)).toEqual([ 3, 4, 5 ]);
        expect(focused.hiddenEarlier).toBe(2);
        expect(focused.hiddenLater).toBe(0);
    });

    it('does not count hidden past shifts between visible shifts as active', () => {
        const shifts = sortEventVolunteerShifts([
            makeShift(1, 100, 600, 'active'),
            makeShift(2, 200, 300, 'past'),
            makeShift(3, 400, 600, 'active'),
            makeShift(4, 600, 700),
        ]);

        const focused = selectEventVolunteerWindow(shifts, /* expanded= */ false, 3);
        expect(focused.visible.map(s => s.id)).toEqual([ 1, 3, 4 ]);
        expect(focused.hiddenActive).toBe(0);
        expect(focused.hiddenEarlier).toBe(1);
        expect(focused.hiddenLater).toBe(0);
    });
});
