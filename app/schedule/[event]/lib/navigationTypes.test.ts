// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { getActiveMobileTab, getRelativeNavigationPath, isExpandableNavigationPathActive,
    kSecondaryNavigationItems } from './navigationTypes';

describe('navigationTypes', () => {
    describe('getActiveMobileTab', () => {
        it('maps primary Overview, Schedule, and Events routes without falling back to More',
            () =>
        {
            expect(getActiveMobileTab('')).toBe('overview');

            expect(getActiveMobileTab('/schedule')).toBe('schedule');
            expect(getActiveMobileTab('/schedule/open')).toBe('schedule');
            expect(getActiveMobileTab('/schedule/offer/42')).toBe('schedule');
            expect(getActiveMobileTab('/shifts')).toBe('schedule');
            expect(getActiveMobileTab('/swap/invite-token')).toBe('schedule');

            expect(getActiveMobileTab('/areas')).toBe('areas');
            expect(getActiveMobileTab('/areas/3')).toBe('areas');
            expect(getActiveMobileTab('/events')).toBe('areas');
            expect(getActiveMobileTab('/events/18/tickets/99')).toBe('areas');
            expect(getActiveMobileTab('/locations')).toBe('areas');
            expect(getActiveMobileTab('/locations/7')).toBe('areas');
        });

        it('maps every registered secondary route and its descendants to More', () => {
            for (const item of kSecondaryNavigationItems) {
                expect(getActiveMobileTab(item.segment)).toBe('more');
                expect(getActiveMobileTab(`${item.segment}/detail`)).toBe('more');
            }
        });

        it('returns undefined for unowned and utility routes so More is never falsely active',
            () =>
        {
            const unownedPaths = [
                '/map',
                '/ticket',
                '/hotel',
                '/feedback',
                '/settings',
                '/advice',
                '/scanner',
                '/vendors/security',
                '/non-existent-route',
            ];

            for (const path of unownedPaths)
                expect(getActiveMobileTab(path)).toBeUndefined();
        });
    });

    describe('isExpandableNavigationPathActive', () => {
        it('highlights only the base route when sub-items exist, and descendants otherwise', () => {
            expect(isExpandableNavigationPathActive('/areas', '/areas', true)).toBe(true);
            expect(isExpandableNavigationPathActive('/areas/4', '/areas', true)).toBe(false);
            expect(isExpandableNavigationPathActive('/areas/4', '/areas', false)).toBe(true);
        });
    });

    describe('getRelativeNavigationPath', () => {
        it('resolves event-scoped paths and normalises trailing slashes', () => {
            expect(getRelativeNavigationPath('/schedule/2026', '2026')).toBe('');
            expect(getRelativeNavigationPath('/schedule/2026/', '2026')).toBe('');
            expect(getRelativeNavigationPath('/schedule/2026/duty-book/stewards', '2026'))
                .toBe('/duty-book/stewards');
            expect(getRelativeNavigationPath('/schedule/other-event/schedule', '2026')).toBe('');
        });
    });
});
