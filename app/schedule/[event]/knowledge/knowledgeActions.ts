// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { LeafDirective } from 'mdast-util-directive';
import type { Root } from 'mdast';
import remarkDirective from 'remark-directive';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

import { getSchedulePath } from '../lib/navigationTypes';
import { isSafeLinkHref } from '@components/Markdown/isSafeLinkHref';

type KnowledgeActionType =
    'email' | 'info' | 'link' | 'location' | 'map' | 'phone' | 'schedule' | 'ticket' | 'whatsapp';

const kKnowledgeActionTypes = new Set<KnowledgeActionType>([
    'email', 'info', 'link', 'location', 'map', 'phone', 'schedule', 'ticket', 'whatsapp',
]);

/**
 * Action button extracted from a `::button[Label]{type="..." url="..."}` Markdown leaf directive.
 */
export interface KnowledgeAction {
    /** Whether `url` points to an external HTTP(S) destination. */
    external: boolean;

    /** Visible button text extracted from the directive label. */
    label: string;

    /** Optional secondary hint displayed beneath the label (e.g. hostname or portal section). */
    subtitle?: string;

    /** Semantic action preset controlling the leading icon. */
    type: KnowledgeActionType;

    /** Validated destination URL or path. */
    url: string;
}

const kDirectiveParser = unified().use(remarkParse).use(remarkDirective);
const kEventPlaceholderPattern = /\{event\}/g;
const kExternalProtocolPattern = /^https?:\/\//i;
const kCollapseBlankLinesPattern = /\r?\n(?:[ \t]*\r?\n){2,}/g;
const kPathTraversalPattern = /(?:^|\/)\.\.(?:\/|$)/;
const kSchedulePrefixPattern = /^\/schedule\/[^/]+/;
const kWhatsAppPhonePathPattern = /^\/\+?(\d{6,15})\/?$/;
const kWhitespacePattern = /\s+/g;
const kWwwPrefixPattern = /^www\./i;

const kScheduleRouteSubtitles: readonly [ prefix: string, label: string ][] = [
    [ '/map', 'Venue map' ],
    [ '/ticket', 'Your ticket' ],
    [ '/hotel', 'Your hotel room' ],
    [ '/schedule', 'Your schedule' ],
    [ '/events', 'Festival programme' ],
    [ '/areas', 'Festival programme' ],
    [ '/duty-book', 'Duty book' ],
    [ '/feedback', 'Feedback' ],
    [ '/vendors/first-aid', 'First Aid schedule' ],
    [ '/vendors/security', 'Security schedule' ],
];

const kSiteRouteSubtitles: readonly [ prefix: string, label: string ][] = [
    [ '/registration', 'Volunteer registration' ],
];

function isValidActionUrl(url: string): boolean {
    const trimmed = url.trim();
    if (!trimmed || !isSafeLinkHref(trimmed))
        return false;

    if (trimmed.startsWith('./')) {
        const remainder = trimmed.slice(2);
        if (remainder.startsWith('/') || remainder.startsWith('\\'))
            return false;

        return !kPathTraversalPattern.test(remainder.split(/[?#]/)[0]);
    }

    if (trimmed.startsWith('/')) {
        const pathname = trimmed.split(/[?#]/)[0];
        return !kPathTraversalPattern.test(pathname);
    }

    return kExternalProtocolPattern.test(trimmed) ||
        /^mailto:/i.test(trimmed) ||
        /^tel:/i.test(trimmed);
}

function extractPlainText(node: { children?: unknown[]; value?: unknown }): string {
    const parts: string[] = [];

    function collect(current: { children?: unknown[]; value?: unknown }) {
        if (typeof current.value === 'string')
            parts.push(current.value);

        if (Array.isArray(current.children)) {
            for (const child of current.children) {
                if (child && typeof child === 'object')
                    collect(child as { children?: unknown[]; value?: unknown });
            }
        }
    }

    collect(node);
    return parts.join('').replace(kWhitespacePattern, ' ').trim();
}

function formatActionSubtitle(url: string, explicitSubtitle?: string): string | undefined {
    const trimmedExplicit = explicitSubtitle?.trim();
    if (trimmedExplicit)
        return trimmedExplicit;

    const lowerUrl = url.toLowerCase();
    if (lowerUrl.startsWith('tel:'))
        return url.slice(4).trim() || undefined;

    if (lowerUrl.startsWith('mailto:'))
        return url.slice(7).split('?')[0].trim() || undefined;

    if (kExternalProtocolPattern.test(url)) {
        try {
            const parsed = new URL(url);
            const hostname = parsed.hostname.replace(kWwwPrefixPattern, '');
            if (hostname === 'wa.me') {
                const match = kWhatsAppPhonePathPattern.exec(parsed.pathname);
                if (match)
                    return `+${match[1]}`;
            }

            return hostname || undefined;
        } catch {
            return undefined;
        }
    }

    if (url.startsWith('./') || url.startsWith('/schedule/')) {
        const pathname = url.startsWith('./')
            ? `/${url.slice(2).split(/[?#]/)[0]}`
            : url.split(/[?#]/)[0].replace(kSchedulePrefixPattern, '');
        const match = kScheduleRouteSubtitles.find(
            ([ prefix ]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
        return match?.[1];
    }

    if (url.startsWith('/')) {
        const pathname = url.split(/[?#]/)[0];
        const match = kSiteRouteSubtitles.find(
            ([ prefix ]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
        return match?.[1];
    }

    return undefined;
}

/**
 * Extracts `::button[Label]{type="..." url="..."}` leaf directives from `markdown`, returning
 * validated `actions` alongside the cleaned Markdown body with those directives stripped.
 */
export function extractKnowledgeActions(markdown: string): {
    actions: KnowledgeAction[];
    markdown: string;
} {
    if (!markdown.includes('::button'))
        return { actions: [], markdown };

    const tree = kDirectiveParser.parse(markdown) as Root;
    const actions: KnowledgeAction[] = [];
    const ranges: { end: number; start: number }[] = [];

    for (const node of tree.children) {
        if (node.type !== 'leafDirective' || node.name !== 'button')
            continue;

        const directive = node as LeafDirective;
        const start = directive.position?.start?.offset;
        const end = directive.position?.end?.offset;
        if (typeof start === 'number' && typeof end === 'number')
            ranges.push({ end, start });

        const label = extractPlainText(directive);
        const rawUrl = (directive.attributes?.url ?? directive.attributes?.href ?? '').trim();
        if (!label || !isValidActionUrl(rawUrl))
            continue;

        const rawType = directive.attributes?.type?.trim().toLowerCase();
        const type: KnowledgeActionType =
            rawType && kKnowledgeActionTypes.has(rawType as KnowledgeActionType)
                ? (rawType as KnowledgeActionType)
                : 'link';

        const subtitle = formatActionSubtitle(
            rawUrl, directive.attributes?.subtitle ?? undefined);

        actions.push({
            external: kExternalProtocolPattern.test(rawUrl),
            label,
            ...(subtitle ? { subtitle } : {}),
            type,
            url: rawUrl,
        });
    }

    if (!ranges.length)
        return { actions: [], markdown };

    let cleaned = markdown;
    for (let index = ranges.length - 1; index >= 0; --index) {
        const { end, start } = ranges[index];
        cleaned = cleaned.slice(0, start) + cleaned.slice(end);
    }

    cleaned = cleaned.replace(kCollapseBlankLinesPattern, '\n\n').trim();
    return { actions, markdown: cleaned };
}

/**
 * Resolves `./` paths relative to `/schedule/<event>/` and expands `{event}` placeholders in
 * internal paths, while leaving site-root `/` paths and external/contact URLs untouched.
 */
export function resolveKnowledgeActionHref(url: string, eventSlug: string): string {
    const encodedSlug = encodeURIComponent(eventSlug);

    if (url.startsWith('./')) {
        const suffix = url.slice(2).replace(kEventPlaceholderPattern, encodedSlug);
        return suffix ? getSchedulePath(eventSlug, `/${suffix}`) : getSchedulePath(eventSlug);
    }

    if (url.startsWith('/'))
        return url.replace(kEventPlaceholderPattern, encodedSlug);

    return url;
}
