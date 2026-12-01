// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Live shift status indicator shown next to "Your schedule" in desktop navigation.
 */
export type NavigationShiftStatus = 'active' | 'upcoming';

/**
 * Program area summary rendered in schedule navigation menus.
 */
interface NavigationArea {
    activeActivities: number;
    id: number;
    name: string;
}

/**
 * Team-scoped Duty Book summary rendered in schedule navigation menus.
 */
interface NavigationDutyBook {
    id: number;
    name: string;
    team: string;
}

/**
 * Team summary rendered under the expandable Volunteers section in schedule navigation menus.
 */
interface NavigationVolunteerTeam {
    name: string;
    slug: string;
}

/**
 * Serializable navigation state shared between desktop and mobile schedule menus.
 */
export interface NavigationData {
    areas: NavigationArea[];
    dutyBooks: NavigationDutyBook[];
    eventSlug: string;
    expandDutyBook: boolean;
    expandEvents: boolean;
    expandVolunteers: boolean;
    hasHelpRequests: boolean;
    hasKnowledgeBase: boolean;
    shiftStatus?: NavigationShiftStatus;
    volunteerTeams: NavigationVolunteerTeam[];
}

/**
 * Builds an absolute URL path within the event schedule portal.
 */
export function getSchedulePath(eventSlug: string, segment?: string): string {
    return segment ? `/schedule2/${eventSlug}${segment}` : `/schedule2/${eventSlug}`;
}

/**
 * Resolves `pathname` relative to the event schedule root, normalizing a trailing slash to `''`.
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
 * Resolves the active mobile bottom navigation tab from a relative schedule pathname.
 */
export function getActiveMobileTab(relativePathname: string): MobileNavigationTab {
    if (isNavigationPathActive(relativePathname, ''))
        return 'overview';
    if (isNavigationPathActive(relativePathname, '/schedule'))
        return 'schedule';
    if (isNavigationPathActive(relativePathname, '/areas'))
        return 'areas';

    return 'more';
}
