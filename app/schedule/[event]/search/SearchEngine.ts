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

const kSubtitleWeight = 0.82;
const kWhitespacePattern = /\s+/;
const kWordCharPattern = /[a-z0-9]/;

/**
 * Pre-normalised entry retained in memory on the client for zero-allocation keystroke scoring.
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
    normalizedSubtitle: string;
    plainAnswer?: string;
    subtitle: string;
    teamColour?: string;
    teamColourDark?: string;
    type: SearchResultType;
}

/**
 * Pre-compiled, pre-normalised schedule search engine executing synchronous fuzzy queries over
 * the compact `SearchIndexPayload` returned by `GET /schedule/[event]/search`.
 */
export class SearchEngine {
    readonly #config: SearchIndexConfig;
    readonly #entries: readonly IndexedSearchEntry[];

    constructor(payload: SearchIndexPayload, eventSlug: string) {
        const entries: IndexedSearchEntry[] = [];
        this.#appendProgramEntries(entries, payload, eventSlug);
        this.#appendPeopleAndKnowledgeEntries(entries, payload, eventSlug);
        this.#appendShortcutEntries(entries, payload, eventSlug);

        this.#config = payload.config;
        this.#entries = entries;
    }

    /**
     * Executes a synchronous fuzzy search for `rawQuery`, returning up to `limit` top-ranked items
     * alongside the total number of matching candidates.
     */
    search(
        rawQuery: string,
        options?: { limit?: number; nowMs?: number }): {
        items: SearchResultItem[];
        totalCount: number;
    } {
        const query = rawQuery.trim();
        if (!query.length)
            return { items: [], totalCount: 0 };

        const limit = options?.limit ?? this.#config.limit;
        const nowMs = options?.nowMs ?? Date.now();
        const queryNormalized = normalizeString(query);
        const tokens = queryNormalized.split(kWhitespacePattern).filter(Boolean);
        const { fuzziness, minimumScore } = this.#config;
        const candidates: {
            entry: IndexedSearchEntry;
            matchSource: 'answer' | 'label' | 'subtitle';
            score: number;
            subtitle: string;
        }[] = [];

        for (const entry of this.#entries) {
            const labelScore = this.#scoreText(
                entry.label, entry.normalizedLabel, query, queryNormalized, tokens, fuzziness);
            const subtitleScore = entry.normalizedSubtitle.length > 0
                ? this.#scoreText(
                    entry.subtitle, entry.normalizedSubtitle, query, queryNormalized, tokens,
                    fuzziness) * kSubtitleWeight
                : 0;

            let bestScore = labelScore;
            let matchSource: 'answer' | 'label' | 'subtitle' = 'label';

            if (subtitleScore > bestScore) {
                bestScore = subtitleScore;
                matchSource = 'subtitle';
            }

            if (tokens.length > 1) {
                const combinedMatch = this.#scoreCombinedTokens(entry, tokens, fuzziness);
                if (combinedMatch && combinedMatch.score > bestScore) {
                    bestScore = combinedMatch.score;
                    matchSource = combinedMatch.usedSubtitle ? 'subtitle' : 'label';
                }
            }

            const baseBonus = kTypeScoreBonus[entry.type];
            let score = bestScore >= minimumScore
                ? bestScore + (matchSource === 'subtitle' ? baseBonus * 0.2 : baseBonus)
                : 0;
            let subtitle = entry.subtitle;

            const answerMatch = this.#scoreAnswerFallback(entry, queryNormalized, tokens);
            if (answerMatch) {
                const answerScore = answerMatch.score + baseBonus;
                if (answerScore >= minimumScore && answerScore > score) {
                    score = answerScore;
                    matchSource = 'answer';
                    subtitle = answerMatch.snippet;
                }
            }

            if (score < minimumScore)
                continue;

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

        const items = candidates.slice(0, limit).map(({ entry, matchSource, score, subtitle }) => ({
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
            teamColourDark: entry.teamColourDark,
            type: entry.type,
        }));

        return { items, totalCount: candidates.length };
    }

    #createEntry(
        fields: Omit<
            IndexedSearchEntry,
            'normalizedAnswer' | 'normalizedLabel' | 'normalizedSubtitle'
        >): IndexedSearchEntry
    {
        return {
            ...fields,
            normalizedAnswer: fields.plainAnswer ? normalizeString(fields.plainAnswer) : undefined,
            normalizedLabel: normalizeString(fields.label),
            normalizedSubtitle: normalizeString(fields.subtitle),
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

        for (const [ activityId, name, teamName, teamColour, teamColourDark ] of payload.shifts) {
            entries.push(this.#createEntry({
                href: getSchedulePath(eventSlug, `/events/${activityId}`),
                id: `shift:${activityId}:${name}`,
                label: name,
                subtitle: teamName,
                teamColour,
                teamColourDark,
                type: 'shift',
            }));
        }
    }

    #appendPeopleAndKnowledgeEntries(
        entries: IndexedSearchEntry[],
        payload: SearchIndexPayload,
        eventSlug: string): void
    {
        for (const [
            slug, name, volunteerCount, teamColour, teamColourDark, singleTeam,
        ] of payload.teams) {
            const href = singleTeam
                ? getSchedulePath(eventSlug, '/volunteers')
                : getSchedulePath(eventSlug, `/volunteers/teams/${slug}`);

            entries.push(this.#createEntry({
                href,
                id: `team:${slug}`,
                label: name,
                subtitle: pluralize(volunteerCount, 'volunteer'),
                teamColour,
                teamColourDark,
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
            id, label, plainText, teamSlug, teamName, teamColour, teamColourDark, hidden,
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
                teamColourDark,
                type: 'duty-book',
            }));
        }
    }

    #appendShortcutEntries(
        entries: IndexedSearchEntry[],
        payload: SearchIndexPayload,
        eventSlug: string): void
    {
        for (const [ segment, label, subtitle, icon ] of payload.shortcuts) {
            entries.push(this.#createEntry({
                href: getSchedulePath(eventSlug, segment),
                icon,
                id: `shortcut:${segment}`,
                label,
                subtitle,
                type: 'shortcut',
            }));
        }
    }

    #scoreText(
        raw: string,
        normalized: string,
        query: string,
        queryNormalized: string,
        tokens: readonly string[],
        fuzziness: number): number
    {
        let best = stringScorePreNormalized(raw, normalized, query, queryNormalized, fuzziness);

        const subIndex = normalized.indexOf(queryNormalized);
        if (subIndex !== -1) {
            const atBoundary = subIndex === 0 || normalized[subIndex - 1] === ' ';
            const lengthRatio = normalized.length > 0
                ? queryNormalized.length / normalized.length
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
                const tokenScore = normalized.includes(token)
                    ? 0.78
                    : stringScorePreNormalized(raw, normalized, token, token, fuzziness);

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

    #scoreCombinedTokens(
        entry: IndexedSearchEntry,
        tokens: readonly string[],
        fuzziness: number): { score: number; usedSubtitle: boolean } | undefined
    {
        if (!entry.normalizedSubtitle.length)
            return undefined;

        let sum = 0;
        let usedSubtitle = false;

        for (const token of tokens) {
            const labelTokenScore = entry.normalizedLabel.includes(token)
                ? 0.78
                : stringScorePreNormalized(
                    entry.label, entry.normalizedLabel, token, token, fuzziness);
            const subtitleTokenScore = (entry.normalizedSubtitle.includes(token)
                ? 0.78
                : stringScorePreNormalized(
                    entry.subtitle, entry.normalizedSubtitle, token, token, fuzziness))
                * kSubtitleWeight;

            const bestTokenScore = Math.max(labelTokenScore, subtitleTokenScore);
            if (bestTokenScore < 0.35)
                return undefined;

            if (subtitleTokenScore > labelTokenScore)
                usedSubtitle = true;

            sum += bestTokenScore;
        }

        return {
            score: sum / tokens.length,
            usedSubtitle,
        };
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
            const atWordBoundary = fullIndex === 0 ||
                !kWordCharPattern.test(entry.normalizedAnswer[fullIndex - 1]);
            return {
                score: atWordBoundary ? 0.64 : 0.56,
                snippet: this.#extractSnippet(entry.plainAnswer, fullIndex, queryNormalized.length),
            };
        }

        if (tokens.length > 1 && tokens.every(token => entry.normalizedAnswer!.includes(token))) {
            const firstIndex = Math.max(0, entry.normalizedAnswer.indexOf(tokens[0]));
            return {
                score: 0.58,
                snippet: this.#extractSnippet(entry.plainAnswer, firstIndex, tokens[0].length),
            };
        }

        return undefined;
    }
}
