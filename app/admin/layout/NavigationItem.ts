// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type SvgIcon from '@mui/material/SvgIcon';

import type { PermissionAccessCheck } from '@lib/auth/access';

/**
 * Individual item to include in a navigation section.
 */
export interface NavigationItem {
    /**
     * Icon to display in front of the item.
     */
    Icon: typeof SvgIcon;

    /**
     * Badge to display on the right-hand side of the item, if any.
     */
    badge?: {
        /**
         * Severity of the badge. Will be considered in the presentation.
         */
        severity?: 'error' | 'success' | 'warning';

        /**
         * Value of the badge. `true` will be shown as a dot, where numeric values other than zero
         * will be shown as a number.
         */
        value: boolean | number;
    };

    /**
     * Optional condition that, when given, must be `true` in order for the menu option to show.
     */
    condition?: boolean;

    /**
     * Label to display as the item's primary text.
     */
    label: string;

    /**
     * Permission behind which access to this menu section or item is gated, if any.
     */
    permission?: PermissionAccessCheck | PermissionAccessCheck[];

    /**
     * URL that should be navigated to when this item has been selected.
     */
    url: string;

    /**
     * Match to apply to the URL (or URL prefix) when deciding on highlight state.
     * @default "prefix"
     */
    urlMatchMode?: 'prefix' | 'strict';

    /**
     * URL prefix that should be used when deciding on highlight state, instead of the `url`.
     */
    urlPrefix?: string;
}

/**
 * Section containing one or more items to include in a navigation menu.
 */
export interface NavigationSection {
    /**
     * Colour in which the section's title will be displayed.
     */
    color?: string;

    /**
     * Whether the section should be expanded by default.
     */
    defaultExpanded?: boolean;

    /**
     * Whether the section should be selected by default when included in a `NavigationSectionGroup`.
     */
    defaultSelected?: boolean;

    /**
     * Header describing what connects the items in this section.
     */
    header: string;

    /**
     * Unique ID of this section with its parent menu. Used for state persistence.
     */
    id: string;

    /**
     * Items to be included in this section.
     */
    items: NavigationItem[];
}

/**
 * Group of sections that can be selectively shown or hidden by the user via a multi-select
 * dropdown control rendered above the selected sections.
 */
export interface NavigationSectionGroup {
    /**
     * Unique ID of this selectable group within its parent menu.
     */
    id: string;

    /**
     * Singular and plural noun used in the selector summary label (e.g. "team" / "teams").
     */
    label: {
        plural: string;
        singular: string;
    };

    /**
     * Sections that the user can select to display below the selector.
     */
    sections: NavigationSection[];

    /**
     * Minimum number of visible sections required before displaying the selector control. When
     * fewer sections remain after permission filtering, they render directly as regular sections.
     * @default 3
     */
    selectorThreshold?: number;
}

/**
 * Either an individual item, a section, or a selectable group of sections to include at the
 * top-level of a navigation menu.
 */
export type NavigationTopLevelItem = NavigationItem | NavigationSection | NavigationSectionGroup;
