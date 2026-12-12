// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { SearchIndexConfig, SearchIndexPayload, SearchResultItem,
    SearchResultType } from './searchTypes';
import { getSchedulePath } from '../lib/navigationTypes';
import { normalizeString, stringScorePreNormalized } from '@lib/StringScore';
import { pluralize } from '../lib/format';

import { kSearchActivityHiddenFlag } from './searchTypes';

/**
 * Priority offsets per entity type so direct matches on high-intent entities (areas, locations,
 * teams, volunteers) naturally rank above similarly named sessions or portal pages.
 */
const kTypeScoreBonus: Record<SearchResultType, number> = {
    area: 0.095,
    location: 0.095,
    team: 0.09,
    volunteer: 0.08,
    shift: 0.06,
    knowledge: 0.05,
    activity: 0,
    shortcut: -0.01,
};

/**
 * Pre-normalized entry retained in memory on the client for zero-allocation keystroke scoring.
 */
interface IndexedSearchEntry {
    avatar?: string;
    hidden?: boolean;
    href: string;
    icon?: string;
    id: string;
    label: string;
    lastEndMs?: number;
    limited?: boolean;
    normalizedAnswer?: string;
    normalizedLabel: string;
    plainAnswer?: string;
    subtitle: string;
    teamColour?: string;
    type: SearchResultType;
}

/**
 * Pre-compiled, pre-normalized search index ready for client-side `executeSearch()` calls.
 */
export interface CompiledSearchIndex {
    readonly config: SearchIndexConfig;
    readonly entries: readonly IndexedSearchEntry[];
}

function createEntry(
    fields: Omit<IndexedSearchEntry, 'normalizedAnswer' | 'normalizedLabel'>): IndexedSearchEntry
{
    return {
        ...fields,
        normalizedAnswer: fields.plainAnswer ? normalizeString(fields.plainAnswer) : undefined,
        normalizedLabel: normalizeString(fields.label),
    };
}

function appendProgramEntries(
    entries: IndexedSearchEntry[],
    payload: SearchIndexPayload,
    eventSlug: string): void
{
    for (const [ id, title, location, flags, lastEndMs ] of payload.activities) {
        entries.push(createEntry({
            hidden: (flags & kSearchActivityHiddenFlag) !== 0 || undefined,
            href: getSchedulePath(eventSlug, `/events/${id}`),
            id: `activity:${id}`,
            label: title,
            lastEndMs,
            subtitle: location || 'Event',
            type: 'activity',
        }));
    }

    for (const [ id, name, locationCount ] of payload.areas) {
        entries.push(createEntry({
            href: getSchedulePath(eventSlug, `/areas/${id}`),
            id: `area:${id}`,
            label: name,
            subtitle: pluralize(locationCount, 'location'),
            type: 'area',
        }));
    }

    for (const [ id, name, areaName, singleActivityId ] of payload.locations) {
        const href = singleActivityId !== undefined
            ? getSchedulePath(eventSlug, `/events/${singleActivityId}`)
            : getSchedulePath(eventSlug, `/locations/${id}`);

        entries.push(createEntry({
            href,
            id: `location:${id}`,
            label: name,
            subtitle: areaName,
            type: 'location',
        }));
    }

    for (const [ activityId, name, teamName, teamColour ] of payload.shifts) {
        entries.push(createEntry({
            href: getSchedulePath(eventSlug, `/events/${activityId}`),
            id: `shift:${activityId}:${name}`,
            label: name,
            subtitle: teamName,
            teamColour,
            type: 'shift',
        }));
    }
}

function appendPeopleAndKnowledgeEntries(
    entries: IndexedSearchEntry[],
    payload: SearchIndexPayload,
    eventSlug: string): void
{
    for (const [ slug, name, volunteerCount, teamColour, singleTeam ] of payload.teams) {
        const href = singleTeam
            ? getSchedulePath(eventSlug, '/volunteers')
            : getSchedulePath(eventSlug, `/volunteers/teams/${slug}`);

        entries.push(createEntry({
            href,
            id: `team:${slug}`,
            label: name,
            subtitle: pluralize(volunteerCount, 'volunteer'),
            teamColour,
            type: 'team',
        }));
    }

    for (const [ id, name, subtitle, avatar ] of payload.volunteers) {
        entries.push(createEntry({
            avatar,
            href: getSchedulePath(eventSlug, `/volunteers/${id}`),
            id: `volunteer:${id}`,
            label: name,
            subtitle,
            type: 'volunteer',
        }));
    }

    for (const [ id, title, icon, limited ] of payload.knowledgeCategories) {
        entries.push(createEntry({
            href: getSchedulePath(eventSlug, `/knowledge/${id}`),
            icon,
            id: `knowledge-cat:${id}`,
            label: title,
            limited: limited === 1 || undefined,
            subtitle: 'Knowledge base',
            type: 'knowledge',
        }));
    }

    for (const [
        categoryId, questionId, question, categoryTitle, limited, plainAnswer,
    ] of payload.knowledgeQuestions) {
        const encodedId = encodeURIComponent(questionId);
        const path = `/knowledge/${categoryId}?q=${encodedId}#${encodedId}`;
        entries.push(createEntry({
            href: getSchedulePath(eventSlug, path),
            id: `knowledge:${categoryId}:${questionId}`,
            label: question,
            limited: limited === 1 || undefined,
            plainAnswer: plainAnswer || undefined,
            subtitle: categoryTitle,
            type: 'knowledge',
        }));
    }
}

/**
 * Expands and pre-normalizes a compact `SearchIndexPayload` for client-side search scoring.
 */
export function compileSearchIndex(
    payload: SearchIndexPayload,
    eventSlug: string,
    options?: { hasTicket?: boolean }): CompiledSearchIndex
{
    const entries: IndexedSearchEntry[] = [];

    appendProgramEntries(entries, payload, eventSlug);
    appendPeopleAndKnowledgeEntries(entries, payload, eventSlug);

    let hasTicketShortcut = false;
    for (const [ segment, label, subtitle, icon ] of payload.shortcuts) {
        if (segment === '/ticket')
            hasTicketShortcut = true;

        entries.push(createEntry({
            href: getSchedulePath(eventSlug, segment),
            icon,
            id: `shortcut:${segment}`,
            label,
            subtitle,
            type: 'shortcut',
        }));
    }

    if (options?.hasTicket && !hasTicketShortcut) {
        entries.push(createEntry({
            href: getSchedulePath(eventSlug, '/ticket'),
            icon: 'ticket',
            id: 'shortcut:/ticket',
            label: 'Your ticket',
            subtitle: 'Volunteer pass',
            type: 'shortcut',
        }));
    }

    return {
        config: payload.config,
        entries,
    };
}

/**
 * Computes the best label match score combining fuzzy `stringScore`, word-boundary substring
 * boosting (to counter length penalties on long FAQ titles), and order-independent token matching.
 */
function scoreLabel(
    entry: IndexedSearchEntry,
    query: string,
    queryNormalized: string,
    tokens: readonly string[],
    fuzziness: number): number
{
    let best = stringScorePreNormalized(
        entry.label, entry.normalizedLabel, query, queryNormalized, fuzziness);

    const subIndex = entry.normalizedLabel.indexOf(queryNormalized);
    if (subIndex !== -1) {
        const atBoundary = subIndex === 0 || entry.normalizedLabel[subIndex - 1] === ' ';
        const lengthRatio = entry.normalizedLabel.length > 0
            ? queryNormalized.length / entry.normalizedLabel.length
            : 0;
        const subScore = atBoundary
            ? 0.72 + Math.min(0.24, lengthRatio * 0.3)
            : 0.58;

        if (subScore > best)
            best = subScore;
    }

    if (tokens.length > 1) {
        let sum = 0;
        let allMatched = true;

        for (const token of tokens) {
            const tokenScore = entry.normalizedLabel.includes(token)
                ? 0.78
                : stringScorePreNormalized(
                    entry.label, entry.normalizedLabel, token, token, fuzziness);

            if (tokenScore < 0.35) {
                allMatched = false;
                break;
            }
            sum += tokenScore;
        }

        if (allMatched)
            best = Math.max(best, sum / tokens.length);
    }

    return best;
}

/**
 * Extracts a short, readable snippet centred around `matchStart` within `plainAnswer`.
 */
function extractSnippet(plainAnswer: string, matchStart: number, matchLength: number): string {
    const start = Math.max(0, matchStart - 22);
    const end = Math.min(plainAnswer.length, matchStart + matchLength + 46);
    const prefix = start > 0 ? '…' : '';
    const suffix = end < plainAnswer.length ? '…' : '';
    return `${prefix}${plainAnswer.slice(start, end).trim()}${suffix}`;
}

/**
 * Falls back to matching inside plain-text FAQ answers when a question title didn't reach the
 * minimum threshold, keeping scores below direct title matches.
 */
function scoreAnswerFallback(
    entry: IndexedSearchEntry,
    queryNormalized: string,
    tokens: readonly string[]): { score: number; snippet: string } | undefined
{
    if (!entry.normalizedAnswer || !entry.plainAnswer || queryNormalized.length < 3)
        return undefined;

    const fullIndex = entry.normalizedAnswer.indexOf(queryNormalized);
    if (fullIndex !== -1) {
        return {
            score: 0.48,
            snippet: extractSnippet(entry.plainAnswer, fullIndex, queryNormalized.length),
        };
    }

    if (tokens.length > 1 && tokens.every(token => entry.normalizedAnswer!.includes(token))) {
        const firstIndex = Math.max(0, entry.normalizedAnswer.indexOf(tokens[0]));
        return {
            score: 0.42,
            snippet: extractSnippet(entry.plainAnswer, firstIndex, tokens[0].length),
        };
    }

    return undefined;
}

/**
 * Executes a synchronous fuzzy search over `index` for `rawQuery`, returning the top ranked items.
 */
export function executeSearch(
    index: CompiledSearchIndex,
    rawQuery: string,
    nowMs = Date.now()): SearchResultItem[]
{
    const query = rawQuery.trim();
    if (!query.length)
        return [];

    const queryNormalized = normalizeString(query);
    const tokens = queryNormalized.split(/\s+/).filter(Boolean);
    const { fuzziness, limit, minimumScore } = index.config;
    const results: SearchResultItem[] = [];

    for (const entry of index.entries) {
        const labelScore = scoreLabel(entry, query, queryNormalized, tokens, fuzziness);
        let score = 0;
        let matchSource: 'answer' | 'label' = 'label';
        let subtitle = entry.subtitle;

        if (labelScore >= minimumScore) {
            score = labelScore + kTypeScoreBonus[entry.type];
        } else {
            const answerMatch = scoreAnswerFallback(entry, queryNormalized, tokens);
            if (!answerMatch || answerMatch.score < minimumScore)
                continue;

            score = answerMatch.score;
            matchSource = 'answer';
            subtitle = answerMatch.snippet;
        }

        if (entry.type === 'activity' && entry.lastEndMs !== undefined && entry.lastEndMs <= nowMs)
            score -= 0.02;

        results.push({
            avatar: entry.avatar,
            hidden: entry.hidden,
            href: entry.href,
            icon: entry.icon,
            id: entry.id,
            label: entry.label,
            limited: entry.limited,
            matchSource,
            score,
            subtitle,
            teamColour: entry.teamColour,
            type: entry.type,
        });
    }

    results.sort((lhs, rhs) => rhs.score - lhs.score || lhs.label.localeCompare(rhs.label));
    return results.slice(0, limit);
}
