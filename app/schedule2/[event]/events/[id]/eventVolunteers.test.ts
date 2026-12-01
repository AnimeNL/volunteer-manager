// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { describe, expect, it } from 'vitest';

import type { EventVolunteerShift } from './eventVolunteers';
import { selectEventVolunteerWindow, sortEventVolunteerShifts } from './eventVolunteers';

function makeShift(overrides: Partial<EventVolunteerShift> & { id: number }): EventVolunteerShift {
    return {
        canViewVolunteer: true,
        endMs: overrides.id * 3600_000 + 3600_000,
        isOwnTeam: true,
        name: `Volunteer ${String(overrides.id).padStart(2, '0')}`,
        startMs: overrides.id * 3600_000,
        state: 'default',
        time: 'Sun, 10:00–11:00',
        userId: overrides.id,
        ...overrides,
    };
}

describe('eventVolunteers', () => {
    it('passes through lists with ten or fewer shifts without overflow', () => {
        const shifts = sortEventVolunteerShifts([
            makeShift({ id: 2, startMs: 2000, endMs: 3000 }),
            makeShift({ id: 1, startMs: 1000, endMs: 2000 }),
        ]);

        const window = selectEventVolunteerWindow(shifts, /* expanded= */ false);
        expect(window.hasOverflow).toBe(false);
        expect(window.totalHidden).toBe(0);
        expect(window.visible.map(s => s.id)).toEqual([ 1, 2 ]);
    });

    it('prioritises active own-team shifts over other active, upcoming, and past shifts', () => {
        const shifts = sortEventVolunteerShifts([
            // 4 past shifts
            makeShift({ id: 1, startMs: 100, endMs: 200, state: 'past' }),
            makeShift({ id: 2, startMs: 200, endMs: 300, state: 'past' }),
            makeShift({ id: 3, startMs: 300, endMs: 400, state: 'past' }),
            makeShift({ id: 4, startMs: 400, endMs: 500, state: 'past' }),
            // 3 active shifts (1 other team, 2 own team)
            makeShift({ id: 5, startMs: 500, endMs: 700, state: 'active', isOwnTeam: false }),
            makeShift({ id: 6, startMs: 500, endMs: 700, state: 'active', isOwnTeam: true }),
            makeShift({ id: 7, startMs: 550, endMs: 750, state: 'active', isOwnTeam: true }),
            // 6 upcoming shifts
            makeShift({ id: 8, startMs: 700, endMs: 800, state: 'default' }),
            makeShift({ id: 9, startMs: 800, endMs: 900, state: 'default' }),
            makeShift({ id: 10, startMs: 900, endMs: 1000, state: 'default' }),
            makeShift({ id: 11, startMs: 1000, endMs: 1100, state: 'default' }),
            makeShift({ id: 12, startMs: 1100, endMs: 1200, state: 'default' }),
            makeShift({ id: 13, startMs: 1200, endMs: 1300, state: 'default' }),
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
            makeShift({ id: 1, startMs: 500, endMs: 700, state: 'active', isOwnTeam: false }),
            makeShift({ id: 2, startMs: 510, endMs: 710, state: 'active', isOwnTeam: true }),
            makeShift({ id: 3, startMs: 520, endMs: 720, state: 'active', isOwnTeam: false }),
            makeShift({ id: 4, startMs: 530, endMs: 730, state: 'active', isOwnTeam: true }),
            makeShift({ id: 5, startMs: 540, endMs: 740, state: 'active', isOwnTeam: true }),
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
            makeShift({ id: 1, startMs: 100, endMs: 200, state: 'past' }),
            makeShift({ id: 2, startMs: 200, endMs: 300, state: 'past' }),
            makeShift({ id: 3, startMs: 300, endMs: 400, state: 'past' }),
            makeShift({ id: 4, startMs: 400, endMs: 500, state: 'past' }),
            makeShift({ id: 5, startMs: 500, endMs: 600, state: 'past' }),
        ]);

        const focused = selectEventVolunteerWindow(shifts, /* expanded= */ false, 3);
        expect(focused.visible.map(s => s.id)).toEqual([ 3, 4, 5 ]);
        expect(focused.hiddenEarlier).toBe(2);
        expect(focused.hiddenLater).toBe(0);
    });

    it('does not count hidden past shifts between visible shifts as active', () => {
        const shifts = sortEventVolunteerShifts([
            // Long active shift starting early
            makeShift({ id: 1, startMs: 100, endMs: 600, state: 'active' }),
            // Shorter shift that started after id 1 and already ended
            makeShift({ id: 2, startMs: 200, endMs: 300, state: 'past' }),
            // Active and upcoming shifts
            makeShift({ id: 3, startMs: 400, endMs: 600, state: 'active' }),
            makeShift({ id: 4, startMs: 600, endMs: 700, state: 'default' }),
        ]);

        const focused = selectEventVolunteerWindow(shifts, /* expanded= */ false, 3);
        expect(focused.visible.map(s => s.id)).toEqual([ 1, 3, 4 ]);
        expect(focused.hiddenActive).toBe(0);
        expect(focused.hiddenEarlier).toBe(1);
        expect(focused.hiddenLater).toBe(0);
    });
});
