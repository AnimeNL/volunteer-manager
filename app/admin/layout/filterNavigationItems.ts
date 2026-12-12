// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { AccessControl } from '@lib/auth/access';
import type { NavigationItem, NavigationTopLevelItem } from './NavigationItem';
import { checkPermission, or } from '@lib/auth/access';

/**
 * Helper function to determine whether an individual navigation item should be kept.
 */
function shouldKeepNavigationItem(
    item: Omit<NavigationItem, 'badge'>, access: AccessControl): boolean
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
 * Filters `items` to only those visible to `access`, pruning empty sections.
 */
export function filterNavigationItems(
    items: NavigationTopLevelItem[], access: AccessControl): NavigationTopLevelItem[]
{
    const filteredItems: NavigationTopLevelItem[] = [];

    for (const item of items) {
        if ('items' in item) {
            const headerAction =
                item.headerAction && shouldKeepNavigationItem(item.headerAction, access)
                    ? item.headerAction
                    : undefined;

            const sectionItems = item.items.filter(subItem =>
                shouldKeepNavigationItem(subItem, access));

            if (sectionItems.length > 0 || !!headerAction) {
                filteredItems.push({
                    ...item,
                    headerAction,
                    items: sectionItems,
                });
            }
        } else if (shouldKeepNavigationItem(item, access)) {
            filteredItems.push(item);
        }
    }

    return filteredItems;
}
