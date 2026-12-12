// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { AccessControl } from '@lib/auth/access';
import type { NavigationTopLevelItem } from './NavigationItem';
import type { NavigationMenuId } from './NavigationMenuId';
import { NavigationMenuClient } from './NavigationMenuClient';
import { fetchMenuStateFromDatabase, updateMenuState } from './NavigationMenuState';
import { filterNavigationItems } from './filterNavigationItems';

/**
 * Props accepted by the <NavigationMenu> component.
 */
interface NavigationMenuProps {
    /**
     * Interface through which the signed in user's access will be confirmed.
     */
    access: AccessControl;

    /**
     * Unique ID of this navigation menu.
     */
    id: NavigationMenuId;

    /**
     * Entries to include in the navigation client.
     */
    items: NavigationTopLevelItem[];

    /**
     * Title of this navigation menu.
     */
    title: string;

    /**
     * Unique ID of the signed in user.
     */
    userId: number;
}

/**
 * The <NavigationMenu> component is the server-side component of the menu, which filters the given
 * items removing ones to which the signed in user does not have access.
 */
export async function NavigationMenu(props: NavigationMenuProps) {
    const filteredItems = filterNavigationItems(props.items, props.access);

    return <NavigationMenuClient items={filteredItems} title={props.title}
                                 state={ await fetchMenuStateFromDatabase(props.userId, props.id) }
                                 updateStateFn={updateMenuState.bind(null, props.id)} />;
}
