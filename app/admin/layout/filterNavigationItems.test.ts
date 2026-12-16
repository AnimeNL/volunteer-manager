// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { NavigationTopLevelItem } from './NavigationItem';
import { AccessControl } from '@lib/auth/access';
import { filterNavigationItems } from './filterNavigationItems';
const kDummyIcon = (() => null) as any;

describe('filterNavigationItems', () => {
    it('should filter items based on permissions', () => {
        const access = new AccessControl({
            grants: [ 'organisation.accounts' ],
        });

        const items: NavigationTopLevelItem[] = [
            {
                Icon: kDummyIcon,
                label: 'Accounts (Granted)',
                url: '/accounts',
                permission: {
                    permission: 'organisation.accounts',
                    operation: 'read',
                },
            },
            {
                Icon: kDummyIcon,
                label: 'Exports (Denied)',
                url: '/exports',
                permission: 'organisation.exports',
            },
        ];

        const passed = filterNavigationItems(items, access) as
            (NavigationTopLevelItem & { label: string })[];
        expect(passed).toHaveLength(1);
        expect(passed[0].label).toBe('Accounts (Granted)');
    });

    it('should support multiple permissions using OR logic (any of them)', () => {
        const access = new AccessControl({
            grants: [ 'organisation.teams' ],
        });

        const items: NavigationTopLevelItem[] = [
            {
                Icon: kDummyIcon,
                label: 'Structure (Granted)',
                url: '/structure',
                permission: [
                    { permission: 'organisation.environments', operation: 'read' },
                    { permission: 'organisation.roles', operation: 'read' },
                    { permission: 'organisation.teams', operation: 'read' },
                ],
            },
            {
                Icon: kDummyIcon,
                label: 'Other Structure (Denied)',
                url: '/other-structure',
                permission: [
                    { permission: 'organisation.environments', operation: 'read' },
                    { permission: 'organisation.roles', operation: 'read' },
                ],
            },
        ];

        const passed = filterNavigationItems(items, access) as
            (NavigationTopLevelItem & { label: string })[];
        expect(passed).toHaveLength(1);
        expect(passed[0].label).toBe('Structure (Granted)');
    });

    it('should filter sub-items within sections and remove section if empty', () => {
        const access = new AccessControl({
            grants: [ 'organisation.accounts' ],
        });

        const items: NavigationTopLevelItem[] = [
            {
                header: 'Section 1 (Has items)',
                id: 'section-1',
                items: [
                    {
                        Icon: kDummyIcon,
                        label: 'Accounts (Granted)',
                        url: '/accounts',
                        permission: {
                            permission: 'organisation.accounts',
                            operation: 'read',
                        },
                    },
                    {
                        Icon: kDummyIcon,
                        label: 'Denied Item',
                        url: '/denied',
                        permission: 'organisation.exports',
                    },
                    {
                        Icon: kDummyIcon,
                        label: 'False Condition',
                        url: '/false-condition',
                        condition: false,
                    },
                ],
            },
            {
                header: 'Section 2 (Empty section)',
                id: 'section-2',
                items: [
                    {
                        Icon: kDummyIcon,
                        label: 'Denied Item 2',
                        url: '/denied2',
                        permission: 'organisation.exports',
                    },
                ],
            },
        ];

        const passed = filterNavigationItems(items, access) as
            (NavigationTopLevelItem & { label: string })[];
        expect(passed).toHaveLength(1);
        
        const section = passed[0];

        expect('header' in section).toBeTruthy();
        if ('header' in section) {
            expect(section.header).toBe('Section 1 (Has items)');
            expect(section.items).toHaveLength(1);
            expect(section.items[0].label).toBe('Accounts (Granted)');
        }
    });

    it('should filter out sections that initially contain no items', () => {
        const access = new AccessControl({ /* no grants */ });
        const items: NavigationTopLevelItem[] = [
            {
                header: 'Empty Section',
                id: 'empty-section',
                items: [],
            },
        ];

        const passed = filterNavigationItems(items, access) as
            (NavigationTopLevelItem & { label: string })[];
        expect(passed).toHaveLength(0);
    });

    it('should remove sections where all items fail condition or permission checks', () => {
        const access = new AccessControl({ /* no grants */ });
        const items: NavigationTopLevelItem[] = [
            {
                header: 'Failing Section',
                id: 'failing-section',
                items: [
                    {
                        Icon: kDummyIcon,
                        label: 'Failing Condition',
                        url: '/failing-cond',
                        condition: false,
                    },
                    {
                        Icon: kDummyIcon,
                        label: 'Failing Permission',
                        url: '/failing-perm',
                        permission: 'organisation.silent',
                    },
                ],
            },
        ];

        const passed = filterNavigationItems(items, access) as
            (NavigationTopLevelItem & { label: string })[];
        expect(passed).toHaveLength(0);
    });
});
