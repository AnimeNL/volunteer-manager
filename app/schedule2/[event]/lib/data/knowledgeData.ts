// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { VolunteerAccessContext } from '../access';
import { Cache } from '@lib/cache';
import { getVolunteerAccess } from '../access';
import { parsePositiveId } from '../format';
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
interface KnowledgeBaseCategoryDetail {
    description?: string;
    icon: string;
    id: number;
    limited: boolean;
    questions: KnowledgeBaseQuestion[];
    title: string;
}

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
    async (eventId: number): Promise<CachedKnowledgeCategory[]> => {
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
                        .map(row => ({
                            description: row.description,
                            icon: row.icon,
                            id: row.id,
                            questions: [ ...row.questions ].sort(
                                (lhs, rhs) => lhs.question.localeCompare(rhs.question)),
                            roles: parseRestrictionList(row.roles),
                            teams: parseRestrictionList(row.teams),
                            title: row.title,
                        }));
                });

        return categories ?? [];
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
    if (!category || category.roles.length > 0 || category.teams.length > 0)
        return null;

    return category.title;
}

/**
 * Returns the ordered list of Knowledge Base categories visible to the signed-in volunteer.
 */
export async function getKnowledgeBaseCategories(
    context: VolunteerAccessContext): Promise<KnowledgeBaseCategorySummary[]>
{
    const categories = await loadKnowledgeBase(context.event.id);
    if (!categories.length)
        return [];

    const hasRestrictedCategory = categories.some(
        category => category.roles.length > 0 || category.teams.length > 0);
    const volunteerAccess = hasRestrictedCategory ? await getVolunteerAccess(context) : undefined;

    return categories
        .filter(category =>
            !volunteerAccess || volunteerAccess.canSeeKnowledgeCategory(category))
        .map(category => ({
            description: category.description,
            icon: category.icon,
            id: category.id,
            limited: category.roles.length > 0 || category.teams.length > 0,
            questionCount: category.questions.length,
            title: category.title,
        }));
}

/**
 * Returns whether the signed-in volunteer can access at least one Knowledge Base category.
 */
export async function hasKnowledgeBaseAccess(
    context: VolunteerAccessContext): Promise<boolean>
{
    const categories = await loadKnowledgeBase(context.event.id);
    if (!categories.length)
        return false;

    const hasUnrestrictedCategory = categories.some(
        category => !category.roles.length && !category.teams.length);
    if (hasUnrestrictedCategory)
        return true;

    const volunteerAccess = await getVolunteerAccess(context);
    return categories.some(category => volunteerAccess.canSeeKnowledgeCategory(category));
}

/**
 * Returns the requested Knowledge Base category and its alphabetically sorted questions if it
 * exists, has visible questions, and is accessible to the signed-in volunteer.
 */
export async function getKnowledgeBaseCategory(
    context: VolunteerAccessContext,
    categoryParam: string): Promise<KnowledgeBaseCategoryDetail | undefined>
{
    const categoryId = parsePositiveId(categoryParam);
    if (!categoryId)
        return undefined;

    const categories = await loadKnowledgeBase(context.event.id);
    const category = categories.find(entry => entry.id === categoryId);
    if (!category)
        return undefined;

    const limited = category.roles.length > 0 || category.teams.length > 0;
    if (limited) {
        const volunteerAccess = await getVolunteerAccess(context);
        if (!volunteerAccess.canSeeKnowledgeCategory(category))
            return undefined;
    }

    return {
        description: category.description,
        icon: category.icon,
        id: category.id,
        limited,
        questions: category.questions,
        title: category.title,
    };
}
