// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { AccessControl } from '@lib/auth/access';
import type { NavigationItem, NavigationSection, NavigationTopLevelItem } from './NavigationItem';
import { checkPermission, or } from '@lib/auth/access';

/**
 * Helper function to determine whether an individual navigation item should be kept.
 */
function shouldKeepNavigationItem(item: NavigationItem, access: AccessControl): boolean
{
    if (item.condition !== undefined && !item.condition)
        return false;

    if (item.permission) {
        const permissions = Array.isArray(item.permission)
            ? or(...item.permission)
            : item.permission;

        if (!checkPermission(access, permissions))
            return false;
    }

    return true;
}

/**
 * Filters `section`'s items to only those visible to `access`, returning `undefined` when empty.
 */
function filterNavigationSection(
    section: NavigationSection, access: AccessControl): NavigationSection | undefined
{
    const sectionItems = section.items.filter(subItem =>
        shouldKeepNavigationItem(subItem, access));

    if (!sectionItems.length)
        return undefined;

    return {
        ...section,
        items: sectionItems,
    };
}

/**
 * Filters `items` to only those visible to `access`, pruning empty sections and section groups.
 */
export function filterNavigationItems(
    items: NavigationTopLevelItem[], access: AccessControl): NavigationTopLevelItem[]
{
    const filteredItems: NavigationTopLevelItem[] = [];

    for (const item of items) {
        if ('sections' in item) {
            const sections = item.sections
                .map(section => filterNavigationSection(section, access))
                .filter((section): section is NavigationSection => !!section);

            if (sections.length > 0) {
                filteredItems.push({
                    ...item,
                    sections,
                });
            }
        } else if ('items' in item) {
            const section = filterNavigationSection(item, access);
            if (section)
                filteredItems.push(section);
        } else if (shouldKeepNavigationItem(item, access)) {
            filteredItems.push(item);
        }
    }

    return filteredItems;
}
