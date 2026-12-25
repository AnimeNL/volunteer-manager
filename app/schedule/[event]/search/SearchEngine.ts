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
    vendor: 0.07,
    shift: 0.06,
    knowledge: 0.05,
    'duty-book': 0.04,
    activity: 0,
    shortcut: -0.01,
};

const kWhitespacePattern = /\s+/;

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
 * Pre-compiled, pre-normalized schedule search engine executing synchronous fuzzy queries over
 * the compact `SearchIndexPayload` returned by `GET /schedule/[event]/search`.
 */
export class SearchEngine {
    readonly #config: SearchIndexConfig;
    readonly #entries: readonly IndexedSearchEntry[];

    constructor(
        payload: SearchIndexPayload,
        eventSlug: string,
        options?: { hasTicket?: boolean })
    {
        const entries: IndexedSearchEntry[] = [];
        this.#appendProgramEntries(entries, payload, eventSlug);
        this.#appendPeopleAndKnowledgeEntries(entries, payload, eventSlug);
        this.#appendShortcutEntries(entries, payload, eventSlug, !!options?.hasTicket);

        this.#config = payload.config;
        this.#entries = entries;
    }

    /**
     * Executes a synchronous fuzzy search for `rawQuery`, returning the top ranked results.
     */
    search(rawQuery: string, nowMs = Date.now()): SearchResultItem[] {
        const query = rawQuery.trim();
        if (!query.length)
            return [];

        const queryNormalized = normalizeString(query);
        const tokens = queryNormalized.split(kWhitespacePattern).filter(Boolean);
        const { fuzziness, limit, minimumScore } = this.#config;
        const candidates: {
            entry: IndexedSearchEntry;
            matchSource: 'answer' | 'label';
            score: number;
            subtitle: string;
        }[] = [];

        for (const entry of this.#entries) {
            const labelScore = this.#scoreLabel(entry, query, queryNormalized, tokens, fuzziness);
            let score = 0;
            let matchSource: 'answer' | 'label' = 'label';
            let subtitle = entry.subtitle;

            if (labelScore >= minimumScore) {
                score = labelScore + kTypeScoreBonus[entry.type];
            } else {
                const answerMatch = this.#scoreAnswerFallback(entry, queryNormalized, tokens);
                if (!answerMatch || answerMatch.score < minimumScore)
                    continue;

                score = answerMatch.score;
                matchSource = 'answer';
                subtitle = answerMatch.snippet;
            }

            if (entry.type === 'activity' &&
                entry.lastEndMs !== undefined &&
                entry.lastEndMs <= nowMs)
            {
                score -= 0.02;
            }

            candidates.push({ entry, matchSource, score, subtitle });
        }

        candidates.sort((lhs, rhs) =>
            rhs.score - lhs.score || lhs.entry.label.localeCompare(rhs.entry.label));

        return candidates.slice(0, limit).map(({ entry, matchSource, score, subtitle }) => ({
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
        }));
    }

    #createEntry(
        fields: Omit<IndexedSearchEntry, 'normalizedAnswer' | 'normalizedLabel'>): IndexedSearchEntry
    {
        return {
            ...fields,
            normalizedAnswer: fields.plainAnswer ? normalizeString(fields.plainAnswer) : undefined,
            normalizedLabel: normalizeString(fields.label),
        };
    }

    #appendProgramEntries(
        entries: IndexedSearchEntry[],
        payload: SearchIndexPayload,
        eventSlug: string): void
    {
        for (const [ id, title, location, flags, lastEndMs ] of payload.activities) {
            entries.push(this.#createEntry({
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
            entries.push(this.#createEntry({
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

            entries.push(this.#createEntry({
                href,
                id: `location:${id}`,
                label: name,
                subtitle: areaName,
                type: 'location',
            }));
        }

        for (const [ activityId, name, teamName, teamColour ] of payload.shifts) {
            entries.push(this.#createEntry({
                href: getSchedulePath(eventSlug, `/events/${activityId}`),
                id: `shift:${activityId}:${name}`,
                label: name,
                subtitle: teamName,
                teamColour,
                type: 'shift',
            }));
        }
    }

    #appendPeopleAndKnowledgeEntries(
        entries: IndexedSearchEntry[],
        payload: SearchIndexPayload,
        eventSlug: string): void
    {
        for (const [ slug, name, volunteerCount, teamColour, singleTeam ] of payload.teams) {
            const href = singleTeam
                ? getSchedulePath(eventSlug, '/volunteers')
                : getSchedulePath(eventSlug, `/volunteers/teams/${slug}`);

            entries.push(this.#createEntry({
                href,
                id: `team:${slug}`,
                label: name,
                subtitle: pluralize(volunteerCount, 'volunteer'),
                teamColour,
                type: 'team',
            }));
        }

        for (const [ id, name, subtitle, avatar ] of payload.volunteers) {
            entries.push(this.#createEntry({
                avatar,
                href: getSchedulePath(eventSlug, `/volunteers/${id}`),
                id: `volunteer:${id}`,
                label: name,
                subtitle,
                type: 'volunteer',
            }));
        }

        for (const [ id, name, team ] of payload.vendors) {
            entries.push(this.#createEntry({
                href: getSchedulePath(eventSlug, `/vendors/${team}`),
                icon: team,
                id: `vendor:${id}`,
                label: name,
                subtitle: team === 'first-aid' ? 'First Aid' : 'Security',
                type: 'vendor',
            }));
        }

        for (const [ id, title, icon, limited ] of payload.knowledgeCategories) {
            entries.push(this.#createEntry({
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
            entries.push(this.#createEntry({
                href: getSchedulePath(eventSlug, path),
                id: `knowledge:${categoryId}:${questionId}`,
                label: question,
                limited: limited === 1 || undefined,
                plainAnswer: plainAnswer || undefined,
                subtitle: categoryTitle,
                type: 'knowledge',
            }));
        }

        for (const [
            id, label, plainText, teamSlug, teamName, teamColour, hidden,
        ] of payload.dutyBookEntries) {
            entries.push(this.#createEntry({
                hidden: hidden === 1 || undefined,
                href: getSchedulePath(
                    eventSlug,
                    `/duty-book?team=${encodeURIComponent(teamSlug)}&incident=${id}`),
                id: `duty-book:${id}`,
                label,
                plainAnswer: plainText || undefined,
                subtitle: `Duty Book · ${teamName}`,
                teamColour,
                type: 'duty-book',
            }));
        }
    }

    #appendShortcutEntries(
        entries: IndexedSearchEntry[],
        payload: SearchIndexPayload,
        eventSlug: string,
        hasTicket: boolean): void
    {
        let hasTicketShortcut = false;
        for (const [ segment, label, subtitle, icon ] of payload.shortcuts) {
            if (segment === '/ticket')
                hasTicketShortcut = true;

            entries.push(this.#createEntry({
                href: getSchedulePath(eventSlug, segment),
                icon,
                id: `shortcut:${segment}`,
                label,
                subtitle,
                type: 'shortcut',
            }));
        }

        if (hasTicket && !hasTicketShortcut) {
            entries.push(this.#createEntry({
                href: getSchedulePath(eventSlug, '/ticket'),
                icon: 'ticket',
                id: 'shortcut:/ticket',
                label: 'Your ticket',
                subtitle: 'Volunteer pass',
                type: 'shortcut',
            }));
        }
    }

    #scoreLabel(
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

    #extractSnippet(plainAnswer: string, matchStart: number, matchLength: number): string {
        const start = Math.max(0, matchStart - 22);
        const end = Math.min(plainAnswer.length, matchStart + matchLength + 46);
        const prefix = start > 0 ? '…' : '';
        const suffix = end < plainAnswer.length ? '…' : '';
        return `${prefix}${plainAnswer.slice(start, end).trim()}${suffix}`;
    }

    #scoreAnswerFallback(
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
                snippet: this.#extractSnippet(entry.plainAnswer, fullIndex, queryNormalized.length),
            };
        }

        if (tokens.length > 1 && tokens.every(token => entry.normalizedAnswer!.includes(token))) {
            const firstIndex = Math.max(0, entry.normalizedAnswer.indexOf(tokens[0]));
            return {
                score: 0.42,
                snippet: this.#extractSnippet(entry.plainAnswer, firstIndex, tokens[0].length),
            };
        }

        return undefined;
    }
}
