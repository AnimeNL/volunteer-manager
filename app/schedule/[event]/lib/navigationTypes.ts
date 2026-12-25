// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Live shift status indicator shown next to "Your schedule" in schedule navigation.
 */
export type NavigationShiftStatus = 'active' | 'imminent' | 'upcoming';

/**
 * Programme area summary rendered in schedule navigation menus.
 */
interface NavigationArea {
    activeActivities: number;
    id: number;
    name: string;
}

/**
 * Serialisable navigation state shared between desktop and mobile schedule menus.
 */
export interface NavigationData {
    areas: NavigationArea[];
    eventSlug: string;
    expandEvents: boolean;
    hasDutyBook: boolean;
    hasHelpRequests: boolean;
    hasKnowledgeBase: boolean;
    pendingHelpRequests?: number;
    shiftStatus?: NavigationShiftStatus;
    unreadDutyBook?: number;
}

/**
 * Minimal subset of `NavigationData` consumed by secondary links and the mobile More sheet.
 */
export type SecondaryNavigationData = Pick<
    NavigationData,
    | 'eventSlug'
    | 'hasDutyBook'
    | 'hasHelpRequests'
    | 'hasKnowledgeBase'
    | 'pendingHelpRequests'
    | 'shiftStatus'
    | 'unreadDutyBook'
>;

/**
 * Builds an absolute URL path within the event schedule portal.
 */
export function getSchedulePath(eventSlug: string, segment?: string): string {
    return segment ? `/schedule/${eventSlug}${segment}` : `/schedule/${eventSlug}`;
}

/**
 * Resolves `pathname` relative to the event schedule root, normalising a trailing slash to `''`.
 */
export function getRelativeNavigationPath(pathname: string, eventSlug?: string): string {
    const baseUrl = eventSlug ? getSchedulePath(eventSlug) : '';
    if (!baseUrl || (pathname !== baseUrl && !pathname.startsWith(`${baseUrl}/`)))
        return '';

    const relative = pathname.slice(baseUrl.length);
    return relative === '/' ? '' : relative;
}

/**
 * Returns whether `relativePathname` matches `targetPath` exactly or as a descendant path segment.
 */
export function isNavigationPathActive(relativePathname: string, targetPath: string): boolean {
    if (targetPath === '')
        return relativePathname === '';

    return relativePathname === targetPath || relativePathname.startsWith(`${targetPath}/`);
}

/**
 * Returns whether an expandable navigation section is active: exact match when sub-items are
 * shown beneath it (so child routes highlight their own sub-item), or prefix match otherwise.
 */
export function isExpandableNavigationPathActive(
    relativePathname: string, basePath: string, hasSubItems: boolean): boolean
{
    return hasSubItems
        ? relativePathname === basePath
        : isNavigationPathActive(relativePathname, basePath);
}

/**
 * Primary tabs available in the mobile floating bottom navigation pill (maximum of four items).
 */
export type MobileNavigationTab = 'overview' | 'schedule' | 'areas' | 'more';

/**
 * Returns whether `relativePathname` belongs to the Events section (`/areas`, `/events`,
 * `/locations`, or `/map` and their descendant routes).
 */
function isEventsNavigationPath(relativePathname: string): boolean {
    return isNavigationPathActive(relativePathname, '/areas') ||
        isNavigationPathActive(relativePathname, '/events') ||
        isNavigationPathActive(relativePathname, '/locations') ||
        isNavigationPathActive(relativePathname, '/map');
}

/**
 * Resolves the active mobile bottom navigation tab from a relative schedule pathname.
 */
export function getActiveMobileTab(relativePathname: string): MobileNavigationTab {
    if (isNavigationPathActive(relativePathname, ''))
        return 'overview';
    if (isNavigationPathActive(relativePathname, '/schedule'))
        return 'schedule';
    if (isEventsNavigationPath(relativePathname))
        return 'areas';

    return 'more';
}
