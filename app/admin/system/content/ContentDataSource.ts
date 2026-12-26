// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { forbidden } from 'next/navigation';
import { z } from 'zod/v4';

import type { AuthenticationContext, User } from '@lib/auth';
import type { ContentScope } from '@lib/ContentScope';
import type { ContentType } from '@lib/database';
import type { ExtractRowModel } from '@app/admin/components/DataTable/server';
import { LogBuilder } from '@lib/log';
import { createDataSource, withContext, withRowModel } from '@app/admin/components/DataTable/server';
import { invalidateCache } from '@lib/cache';
import { requireAuthentication, requireAuthenticationWithEvent,
    requireAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { tContent, tContentCategories, tEvents, tTeams, tUsers } from '@lib/database';

import { kContentType } from '@lib/database';

/**
 * Authorizes access to content within the given `scope`.
 */
export async function authorizeContentScope(
    authenticationContext: AuthenticationContext, scope: ContentScope)
{
    if (scope.eventId === 0) {
        await requireAuthentication(authenticationContext, 'system.content');
    } else if (scope.type === kContentType.FAQ) {
        const { event } = await requireAuthenticationWithEvent(
            authenticationContext, scope.eventId, 'event.knowledge');
        if (!event.flags.enableKnowledgeBase)
            forbidden();
    } else {
        await requireAuthenticationWithEventAndTeam(
            authenticationContext, scope.eventId, scope.teamId);
    }
}

/**
 * Clears all content caches for the given `eventId` and `type`.
 */
export function clearContentCacheForEventAndType(eventId: number, type: ContentType) {
    invalidateCache('event.content', { eventId, type });
}

/**
 * Logs a mutation on content.
 */
export async function writeContentLog(id: number, mutation: string, user: User) {
    const eventsJoin = tEvents.forUseInLeftJoin();
    const teamsJoin = tTeams.forUseInLeftJoin();

    const contentContext = await db.selectFrom(tContent)
        .leftJoin(eventsJoin)
            .on(eventsJoin.eventId.equals(tContent.eventId))
        .leftJoin(teamsJoin)
            .on(teamsJoin.teamId.equals(tContent.teamId))
        .where(tContent.contentId.equals(id))
        .select({
            eventName: eventsJoin.eventShortName,
            teamName: teamsJoin.teamName,
            contentTitle: tContent.contentTitle,
            contentType: tContent.contentType,
        })
        .executeSelectNoneOrOne();

    if (contentContext?.contentType === kContentType.FAQ) {
        LogBuilder.for('UpdateKnowledgeBase')
            .withInitiatorUser(user)
            .withSeverity('Warning')
            .record({
                mutation,
                event: contentContext.eventName ?? 'Global',
                question: contentContext.contentTitle,
            });

        return;
    }

    let resolvedContext = `with unknown context (id: ${id})`;
    if (contentContext) {
        if (!!contentContext.eventName) {
            resolvedContext =
                `"${contentContext.contentTitle}" for ${contentContext.eventName} ` +
                `(${contentContext.teamName})`;
        } else {
            resolvedContext = `"${contentContext.contentTitle}" from global content`;
        }
    }

    LogBuilder.for('UpdateContent')
        .withInitiatorUser(user)
        .withSeverity('Warning')
        .record({
            context: resolvedContext,
            mutation,
        });
}

/**
 * Data source used to populate the content management tables.
 */
export const contentDataSource = createDataSource('admin/system/content', withContext({
    /**
     * Unique ID of the event content is scoped to, or 0 for global content.
     */
    eventId: z.number(),

    /**
     * Unique ID of the team content is scoped to.
     */
    teamId: z.number(),

    /**
     * Kind of content that's being requested.
     */
    type: z.enum(kContentType),

}), withRowModel({
    /**
     * Unique ID of the content.
     */
    id: z.number(),

    /**
     * The markdown content itself.
     */
    content: z.string().optional(),

    /**
     * Length of the content in bytes.
     */
    contentLength: z.number().optional(),

    /**
     * Path of the content, excluding prefixes.
     */
    path: z.string(),

    /**
     * Optional category ID.
     */
    categoryId: z.number().optional(),

    /**
     * Optional category name.
     */
    categoryName: z.string().optional(),

    /**
     * Order of the category (for sorting).
     */
    categoryOrder: z.number().optional(),

    /**
     * Title of the content.
     */
    title: z.string(),

    /**
     * Date and time at which the content was last updated.
     */
    updatedOn: z.string(),

    /**
     * Full name of the user who last updated the content.
     */
    updatedBy: z.object({
        id: z.number(),
        name: z.string(),
    }).optional(),

    /**
     * Whether the content is protected and cannot be deleted.
     */
    protected: z.boolean(),

}), {
    async authorize(operation, props, context) {
        await authorizeContentScope(props.authenticationContext, context);
    },

    async delete(params, props, context) {
        const affectedRows = await db.update(tContent)
            .set({ revisionVisible: false })
            .where(tContent.contentId.equals(params.id)
                .and(tContent.eventId.equals(context.eventId))
                .and(tContent.teamId.equals(context.teamId))
                .and(tContent.contentType.equals(context.type))
                .and(tContent.contentProtected.equals(false)))
            .executeUpdate();

        if (affectedRows) {
            await writeContentLog(params.id, 'Deleted', props.authenticationContext.user!);
            clearContentCacheForEventAndType(context.eventId, context.type);
        }

        return !!affectedRows;
    },

    async list(params, props, context) {
        const contentCategoriesJoin = tContentCategories.forUseInLeftJoin();

        let sortField: 'path' | 'title' | 'updatedOn' | 'updatedBy.name' | 'categoryOrder';
        switch (params.sort.field) {
            case 'categoryName':
            case 'categoryOrder':
                sortField = 'categoryOrder';
                break;

            case 'title':
            case 'updatedOn':
                sortField = params.sort.field as 'title' | 'updatedOn';
                break;

            case 'updatedBy':
                sortField = 'updatedBy.name';
                break;

            default:
                sortField = 'path';
                break;
        }

        const { count, data } = await db.selectFrom(tContent)
            .innerJoin(tUsers)
                .on(tUsers.userId.equals(tContent.revisionAuthorId))
            .leftJoin(contentCategoriesJoin)
                .on(contentCategoriesJoin.categoryId.equals(tContent.contentCategoryId))
            .where(tContent.eventId.equals(context.eventId)
                .and(tContent.teamId.equals(context.teamId))
                .and(tContent.contentType.equals(context.type))
                .and(tContent.revisionVisible.equals(true))
                .and(tContent.contentPath.containsInsensitiveIfValue(params.search).or(
                     tContent.contentTitle.containsInsensitiveIfValue(params.search))))
            .select({
                id: tContent.contentId,
                path: tContent.contentPath,
                contentLength: tContent.content.length(),
                categoryId: contentCategoriesJoin.categoryId,
                categoryName: contentCategoriesJoin.categoryTitle,
                categoryOrder: contentCategoriesJoin.categoryOrder,
                title: tContent.contentTitle,
                updatedOn: db.dateTimeAsString(tContent.revisionDate),
                updatedBy: {
                    id: tUsers.userId,
                    name: tUsers.name,
                },
                protected: tContent.contentProtected,
            })
            .orderBy(sortField, params.sort.direction)
                .orderBy('title', 'asc')
            .limit(params.page.limit)
                .offset(params.page.offset)
            .executeSelectPage();

        return {
            rowCount: count,
            rows: data,
        };
    },
});

export type ContentRowModel = ExtractRowModel<typeof contentDataSource>;
