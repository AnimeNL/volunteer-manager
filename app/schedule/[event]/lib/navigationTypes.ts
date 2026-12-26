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
    emergencyHref?: string;
    eventSlug: string;
    hasDutyBook: boolean;
    hasHelpRequests: boolean;
    hasKnowledgeBase: boolean;
    hasMap: boolean;
    pendingHelpRequests?: number;
    shiftStatus?: NavigationShiftStatus;
    unreadDutyBook?: number;
}

/**
 * Minimal subset of `NavigationData` consumed by secondary links and the mobile More sheet.
 */
export type SecondaryNavigationData = Pick<
    NavigationData,
    | 'emergencyHref'
    | 'eventSlug'
    | 'hasDutyBook'
    | 'hasHelpRequests'
    | 'hasKnowledgeBase'
    | 'hasMap'
    | 'pendingHelpRequests'
    | 'shiftStatus'
    | 'unreadDutyBook'
>;

/**
 * Identifiers for secondary schedule routes surfaced in the desktop sidebar and mobile More sheet.
 */
export type SecondaryNavigationId = 'duty-book' | 'help-requests' | 'knowledge' | 'volunteers';

/**
 * Shared metadata describing a secondary schedule navigation destination.
 */
interface SecondaryNavigationDefinition {
    id: SecondaryNavigationId;
    label: string;
    segment: string;
}

/**
 * Canonical ordered registry of secondary schedule routes, serving as the single source of truth
 * for both desktop/mobile navigation lists and mobile `More` active-tab detection.
 */
export const kSecondaryNavigationItems: readonly SecondaryNavigationDefinition[] = [
    { id: 'duty-book', label: 'Duty book', segment: '/duty-book' },
    { id: 'help-requests', label: 'Help requests', segment: '/help-requests' },
    { id: 'knowledge', label: 'Knowledge base', segment: '/knowledge' },
    { id: 'volunteers', label: 'Volunteers', segment: '/volunteers' },
];

/**
 * Route segments owned by the "Your schedule" primary navigation section.
 */
const kScheduleNavigationSegments: readonly string[] = [
    '/schedule',
    '/shifts',
    '/swap',
];

/**
 * Route segments owned by the "Events" primary navigation section.
 */
export const kEventsNavigationSegments: readonly string[] = [
    '/areas',
    '/events',
    '/locations',
];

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
 * Returns whether `relativePathname` belongs to the Schedule primary section (`/schedule`,
 * `/shifts`, or `/swap` and their descendant routes).
 */
export function isScheduleNavigationPath(relativePathname: string): boolean {
    return kScheduleNavigationSegments.some(
        segment => isNavigationPathActive(relativePathname, segment));
}

/**
 * Returns whether `relativePathname` belongs to the Events primary section (`/areas`, `/events`,
 * or `/locations` and their descendant routes).
 */
function isEventsNavigationPath(relativePathname: string): boolean {
    return kEventsNavigationSegments.some(
        segment => isNavigationPathActive(relativePathname, segment));
}

/**
 * Resolves the active mobile bottom navigation tab from a relative schedule pathname, or
 * `undefined` when the route is unowned by the four primary tabs (such as `/map`, `/ticket`,
 * `/hotel`, `/feedback`, `/settings`, `/advice`, `/scanner`, `/vendors/*`, or unknown routes).
 */
export function getActiveMobileTab(relativePathname: string): MobileNavigationTab | undefined {
    if (isNavigationPathActive(relativePathname, ''))
        return 'overview';
    if (isScheduleNavigationPath(relativePathname))
        return 'schedule';
    if (isEventsNavigationPath(relativePathname))
        return 'areas';
    if (kSecondaryNavigationItems.some(
        item => isNavigationPathActive(relativePathname, item.segment)))
    {
        return 'more';
    }

    return undefined;
}
