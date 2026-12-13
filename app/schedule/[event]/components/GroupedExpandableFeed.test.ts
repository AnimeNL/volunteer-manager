// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { describe, expect, it } from 'vitest';

import { groupScheduleEntries } from './GroupedExpandableFeed';

describe('groupScheduleEntries', () => {
    it('returns an empty array when given no items', () => {
        expect(groupScheduleEntries([], () => ({ key: 'x', label: 'X' }))).toEqual([]);
    });

    it('groups entries by key while preserving first-seen group and item order', () => {
        const entries = [
            { id: 1, year: '2026' },
            { id: 2, year: '2026' },
            { id: 3, year: '2025' },
            { id: 4, year: '2026' },
            { id: 5, year: '2024' },
        ];

        const groups = groupScheduleEntries(
            entries,
            entry => ({ key: entry.year, label: entry.year }));

        expect(groups).toEqual([
            {
                key: '2026',
                label: '2026',
                items: [
                    { id: 1, year: '2026' },
                    { id: 2, year: '2026' },
                    { id: 4, year: '2026' },
                ],
            },
            {
                key: '2025',
                label: '2025',
                items: [
                    { id: 3, year: '2025' },
                ],
            },
            {
                key: '2024',
                label: '2024',
                items: [
                    { id: 5, year: '2024' },
                ],
            },
        ]);
    });
});
