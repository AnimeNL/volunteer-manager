// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { formatMutation } from './ScheduleHistoryDataSource';

import { kScheduleMutation } from '@lib/database';

describe('formatMutation', () => {
    const kTimezone = 'Europe/Amsterdam';

    it('formats shift offer and cancellation mutations', () => {
        expect(formatMutation({
            mutation: kScheduleMutation.Offered,
            beforeShift: 'Steward Patrol',
            beforeUser: 'Sara Visser',
            afterUser: 'Sara Visser',
        }, kTimezone)).toBe('Offered a Steward Patrol shift');

        expect(formatMutation({
            mutation: kScheduleMutation.OfferCancelled,
            beforeShift: 'Steward Patrol',
            beforeUser: 'Sara Visser',
            afterUser: 'Sara Visser',
        }, kTimezone)).toBe('Withdrew the offer for a Steward Patrol shift');
    });

    it('formats dismissed shift offer mutations', () => {
        expect(formatMutation({
            mutation: kScheduleMutation.OfferDismissed,
            beforeShift: 'Steward Patrol',
            beforeUser: 'Sara Visser',
            afterUser: 'Sara Visser',
        }, kTimezone)).toBe('Dismissed the Steward Patrol shift offer for Sara Visser');

        expect(formatMutation({
            mutation: kScheduleMutation.OfferDismissed,
            beforeShift: 'Steward Patrol',
        }, kTimezone)).toBe('Dismissed the offer for a Steward Patrol shift');
    });

    it('formats opened and closed shift mutations', () => {
        expect(formatMutation({
            mutation: kScheduleMutation.Opened,
            beforeShift: 'Steward Patrol',
            beforeUser: 'Sara Visser',
            afterUser: 'Sara Visser',
        }, kTimezone)).toBe('Marked a Steward Patrol shift for Sara Visser as open');

        expect(formatMutation({
            mutation: kScheduleMutation.Opened,
            beforeShift: 'Steward Patrol',
        }, kTimezone)).toBe('Marked an unassigned Steward Patrol shift as open');

        expect(formatMutation({
            mutation: kScheduleMutation.Closed,
            beforeShift: 'Steward Patrol',
            beforeUser: 'Sara Visser',
            afterUser: 'Sara Visser',
        }, kTimezone)).toBe('Marked a Steward Patrol shift for Sara Visser as no longer open');

        expect(formatMutation({
            mutation: kScheduleMutation.Closed,
            beforeShift: 'Steward Patrol',
        }, kTimezone)).toBe('Marked an unassigned Steward Patrol shift as no longer open');
    });

    it('formats existing created, deleted, and updated mutations', () => {
        expect(formatMutation({
            mutation: kScheduleMutation.Created,
            afterShift: 'Steward Patrol',
            afterUser: 'Sara Visser',
        }, kTimezone)).toBe('Created a new shift for Sara Visser');

        expect(formatMutation({
            mutation: kScheduleMutation.Deleted,
            beforeShift: 'Steward Patrol',
            beforeUser: 'Sara Visser',
        }, kTimezone)).toBe('Removed a Steward Patrol shift for Sara Visser');

        expect(formatMutation({
            mutation: kScheduleMutation.Updated,
            beforeShift: 'Steward Patrol',
            beforeUser: 'Sara Visser',
            afterUser: 'Peter Beverloo',
        }, kTimezone)).toBe('Moved a Steward Patrol shift from Sara Visser to Peter Beverloo');
    });
});
