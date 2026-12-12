// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { ScheduleAccessContext } from '../lib/access';
import { Cache } from '@lib/cache';
import { parsePositiveId } from '../lib/format';
import db, { tContent, tContentCategories } from '@lib/database';

import { kContentType } from '@lib/database/Types';

/**
 * Single Knowledge Base question and its Markdown answer.
 */
interface KnowledgeBaseQuestion {
    answer: string;
    id: string;
    question: string;
}

/**
 * Normalized Knowledge Base category and its pre-sorted FAQ questions cached per event in
 * `@lib/cache` (`VolunteerPortal`).
 */
interface CachedKnowledgeCategory {
    description?: string;
    icon: string;
    id: number;
    limited: boolean;
    questions: KnowledgeBaseQuestion[];
    roles: string[];
    teams: string[];
    title: string;
}

/**
 * Knowledge Base category visible to a volunteer on the index page.
 */
export interface KnowledgeBaseCategorySummary {
    description?: string;
    icon: string;
    id: number;
    limited: boolean;
    questionCount: number;
    title: string;
}

/**
 * Full Knowledge Base category detail including all alphabetically sorted FAQ questions.
 */
export interface KnowledgeBaseCategoryDetail {
    description?: string;
    icon: string;
    id: number;
    limited: boolean;
    questions: KnowledgeBaseQuestion[];
    title: string;
}

/**
 * Shared empty fallback preserving a stable reference for events with no FAQ categories.
 */
const kEmptyKnowledgeBase: readonly CachedKnowledgeCategory[] = [];

/**
 * Splits a comma-separated restriction string (`categoryRoles` or `categoryTeams`) into non-empty
 * string identifiers.
 */
function parseRestrictionList(value: string): string[] {
    return value ? value.split(',').filter(Boolean) : [];
}

/**
 * Loads all non-empty Knowledge Base categories and their sorted FAQ questions for `eventId`,
 * backed by the permanent `VolunteerPortal` cache and deduplicated per request via `React.cache`.
 */
const loadKnowledgeBase = cache(
    async (eventId: number): Promise<readonly CachedKnowledgeCategory[]> => {
        const categories =
            await Cache.getInstance('VolunteerPortal').getOrInsert<CachedKnowledgeCategory[]>(
                { eventId, type: 'knowledge' },
                async () => {
                    const rows = await db.selectFrom(tContentCategories)
                        .innerJoin(tContent)
                            .on(tContent.contentType.equals(kContentType.FAQ))
                                .and(tContent.contentCategoryId.equals(
                                    tContentCategories.categoryId))
                                .and(tContent.revisionVisible.equals(/* true= */ 1))
                        .where(tContentCategories.eventId.equals(eventId))
                            .and(tContentCategories.categoryDeleted.isNull())
                        .select({
                            description: tContentCategories.categoryDescription,
                            icon: tContentCategories.categoryIcon,
                            id: tContentCategories.categoryId,
                            questions: db.aggregateAsArray({
                                answer: tContent.content,
                                id: tContent.contentPath,
                                question: tContent.contentTitle,
                            }),
                            roles: tContentCategories.categoryRoles,
                            teams: tContentCategories.categoryTeams,
                            title: tContentCategories.categoryTitle,
                        })
                        .groupBy(tContentCategories.categoryId)
                        .orderBy(tContentCategories.categoryOrder, 'asc')
                        .executeSelectMany();

                    return rows
                        .filter(row => row.questions.length > 0)
                        .map(row => {
                            const roles = parseRestrictionList(row.roles);
                            const teams = parseRestrictionList(row.teams);
                            return {
                                description: row.description,
                                icon: row.icon,
                                id: row.id,
                                limited: roles.length > 0 || teams.length > 0,
                                questions: [ ...row.questions ].sort(
                                    (lhs, rhs) => lhs.question.localeCompare(rhs.question)),
                                roles,
                                teams,
                                title: row.title,
                            };
                        });
                });

        return categories ?? kEmptyKnowledgeBase;
    });

/**
 * Returns the title of an unrestricted Knowledge Base category for metadata generation, or `null`
 * when the category does not exist for `eventId` or has role/team restrictions.
 */
export async function getUnrestrictedKnowledgeCategoryTitle(
    eventId: number, categoryId: number): Promise<string | null>
{
    const categories = await loadKnowledgeBase(eventId);
    const category = categories.find(entry => entry.id === categoryId);
    return category && !category.limited ? category.title : null;
}

/**
 * Returns the ordered list of Knowledge Base categories visible to the signed-in volunteer.
 */
export async function getKnowledgeBaseCategories(
    context: ScheduleAccessContext): Promise<KnowledgeBaseCategorySummary[]>
{
    const categories = await loadKnowledgeBase(context.event.id);
    if (!categories.length)
        return [];

    return categories
        .filter(category => context.volunteers.canSeeKnowledgeCategory(category))
        .map(category => ({
            description: category.description,
            icon: category.icon,
            id: category.id,
            limited: category.limited,
            questionCount: category.questions.length,
            title: category.title,
        }));
}

/**
 * Returns whether the signed-in volunteer can access at least one Knowledge Base category.
 */
export async function hasKnowledgeBaseAccess(
    context: ScheduleAccessContext): Promise<boolean>
{
    const categories = await loadKnowledgeBase(context.event.id);
    return categories.some(category => context.volunteers.canSeeKnowledgeCategory(category));
}

/**
 * Returns the Knowledge Base categories visible to the signed-in volunteer along with the
 * underlying cache array reference for `WeakMap`-backed derived indexing and ETag tracking.
 */
export async function getVisibleKnowledgeBase(context: ScheduleAccessContext): Promise<{
    cacheKey: object;
    categories: KnowledgeBaseCategoryDetail[];
}> {
    const allCategories = await loadKnowledgeBase(context.event.id);
    const categories = allCategories
        .filter(category => context.volunteers.canSeeKnowledgeCategory(category))
        .map(category => ({
            description: category.description,
            icon: category.icon,
            id: category.id,
            limited: category.limited,
            questions: category.questions,
            title: category.title,
        }));

    return { cacheKey: allCategories, categories };
}

/**
 * Returns the requested Knowledge Base category and its alphabetically sorted questions if it
 * exists, has visible questions, and is accessible to the signed-in volunteer.
 */
export async function getKnowledgeBaseCategory(
    context: ScheduleAccessContext,
    categoryParam: string): Promise<KnowledgeBaseCategoryDetail | undefined>
{
    const categoryId = parsePositiveId(categoryParam);
    if (!categoryId)
        return undefined;

    const categories = await loadKnowledgeBase(context.event.id);
    const category = categories.find(entry => entry.id === categoryId);
    if (!category)
        return undefined;

    if (category.limited && !context.volunteers.canSeeKnowledgeCategory(category))
        return undefined;

    return {
        description: category.description,
        icon: category.icon,
        id: category.id,
        limited: category.limited,
        questions: category.questions,
        title: category.title,
    };
}
