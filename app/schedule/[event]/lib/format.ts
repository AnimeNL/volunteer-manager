// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

const kRegexSpecialPattern = /[.*+?^${}()|[\]\\]/g;
const kDashPattern = /[-–—]/g;
const kWhitespacePattern = /\s+/g;
const kLeadingSeparatorPattern = /^[\s\-–—:,|/]+/;
const kWrappedParensPattern = /^\(([^()]+)\)$/;
const kLeadingOnPattern = /^on\s+/i;
const kTrailingSeparatorPattern = /[\s\-–—:,|/]+$/;
const kPositiveIntPattern = /^[1-9]\d*$/;
const kHttpUrlPattern = /^https?:\/\//i;

/**
 * Returns whether `value` is a non-empty `http:` or `https:` URL string.
 */
export function isHttpUrl(value: string | undefined): value is string {
    return !!value && kHttpUrlPattern.test(value);
}

/**
 * Builds a case-insensitive regular expression matching `title` on token boundaries, tolerating
 * differences in whitespace runs and dash characters (`-`, `–`).
 */
function buildTitlePattern(title: string): RegExp {
    const escaped = title
        .replace(kRegexSpecialPattern, '\\$&')
        .replace(kDashPattern, '[-–—]')
        .replace(kWhitespacePattern, '\\s+');

    return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu');
}

/**
 * Formats a ticket price given in `cents` as a compact EUR label (e.g. `€20` or `€12.50`).
 */
export function formatEuroPrice(cents: number): string {
    const euros = cents / 100;
    return Number.isInteger(euros) ? `€${euros}` : `€${euros.toFixed(2)}`;
}

/**
 * Strips a redundant `activityTitle` (including any generic prefix preceding it, such as
 * `"Events Ticket: "`) as well as leading separators and `"on "` from a ticket product name.
 */
export function formatTicketProductName(productName: string, activityTitle: string): string {
    const trimmedProduct = productName.trim();
    const trimmedTitle = activityTitle.trim();
    const match = trimmedTitle ? buildTitlePattern(trimmedTitle).exec(trimmedProduct) : null;

    if (match) {
        const after = trimmedProduct.slice(match.index + match[0].length)
            .replace(kLeadingSeparatorPattern, '')
            .replace(kWrappedParensPattern, '$1')
            .replace(kLeadingOnPattern, '')
            .trim();

        if (after)
            return after;

        const before = trimmedProduct.slice(0, match.index)
            .replace(kTrailingSeparatorPattern, '')
            .trim();

        if (before)
            return before;
    }

    return trimmedProduct.replace(kLeadingOnPattern, '').trim() || trimmedProduct;
}

/**
 * Parses a canonical positive integer entity identifier from a route parameter, returning
 * `undefined` when the value is missing, non-numeric, or non-positive.
 */
export function parsePositiveId(value: string): number | undefined {
    if (!kPositiveIntPattern.test(value))
        return undefined;

    const id = Number(value);
    return Number.isSafeInteger(id) ? id : undefined;
}

/**
 * List formatter joining volunteer first names as English prose (e.g. "A, B and C").
 */
const kNameFormatter = new Intl.ListFormat('en-GB', {
    style: 'long',
    type: 'conjunction',
});

/**
 * Formats an array of volunteer first names as English prose (e.g. "Emma and Lucas").
 */
export function formatVolunteerNames(firstNames: readonly string[]): string {
    return kNameFormatter.format(firstNames);
}

/**
 * Formats a count with a singular or plural noun label (e.g. `1 ticket` or `3 tickets`).
 */
export function pluralize(
    count: number, singular: string, plural: string = `${singular}s`): string
{
    return count === 1 ? `1 ${singular}` : `${count} ${plural}`;
}

/**
 * Formats the elapsed time between `fromMs` and `nowMs` as a compact relative phrase suitable for
 * narrow tile captions (e.g. `just now`, `2m ago`, `3h ago`, `2d ago`).
 */
export function formatShortRelativeTime(fromMs: number, nowMs: number): string {
    const elapsedSeconds = Math.max(0, Math.floor((nowMs - fromMs) / 1000));
    if (elapsedSeconds < 60)
        return 'just now';

    const elapsedMinutes = Math.floor(elapsedSeconds / 60);
    if (elapsedMinutes < 60)
        return `${elapsedMinutes}m ago`;

    const elapsedHours = Math.floor(elapsedMinutes / 60);
    if (elapsedHours < 24)
        return `${elapsedHours}h ago`;

    const elapsedDays = Math.floor(elapsedHours / 24);
    return `${elapsedDays}d ago`;
}
