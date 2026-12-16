// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildFallbackIncidentSummary } from './DutyBookSummaryTask';

describe('buildFallbackIncidentSummary', () => {
    it('returns the full text when there are 6 or fewer words', () => {
        expect(buildFallbackIncidentSummary('Lost badge at main entrance')).toBe(
            'Lost badge at main entrance');
        expect(buildFallbackIncidentSummary('One two three four five six')).toBe(
            'One two three four five six');
    });

    it('truncates to the first 6 words with an ellipsis when longer', () => {
        expect(buildFallbackIncidentSummary(
            'Volunteer slipped on wet stairs near the main stage')).toBe(
            'Volunteer slipped on wet stairs near…');
    });

    it('normalizes extra whitespace and newlines', () => {
        expect(buildFallbackIncidentSummary(
            '  First   second\n\nthird\tfourth   fifth   sixth   seventh  ')).toBe(
            'First second third fourth fifth sixth…');
    });

    it('handles empty or whitespace-only input', () => {
        expect(buildFallbackIncidentSummary('   \n\t  ')).toBe('');
    });
});
