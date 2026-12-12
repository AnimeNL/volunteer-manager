// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { NextRequest } from 'next/server';

import { SearchIndexBuilder } from './SearchIndexBuilder';
import { resolveScheduleAccess } from '../lib/access';

const kErrorHeaders = {
    'Cache-Control': 'private, no-store',
};

/**
 * Serves the compact, permission-scoped schedule search index with `ETag` / `304 Not Modified`
 * revalidation for the signed-in volunteer.
 */
export async function GET(
    request: NextRequest,
    context: RouteContext<'/schedule2/[event]/search'>): Promise<Response>
{
    const { event: eventSlug } = await context.params;

    const accessResult = await resolveScheduleAccess(eventSlug);
    if (accessResult.status !== 'ok') {
        const status = accessResult.status === 'unauthorized'
            ? 401
            : accessResult.status === 'not-found' ? 404 : 403;

        return new Response(null, { status, headers: kErrorHeaders });
    }

    const builder = new SearchIndexBuilder(accessResult.context);
    const { etag, payload } = await builder.build({
        ifNoneMatch: request.headers.get('if-none-match'),
    });

    const headers = {
        'Cache-Control': 'private, no-cache',
        'ETag': etag,
        'Vary': 'Cookie',
    };

    if (!payload)
        return new Response(null, { status: 304, headers });

    return Response.json(payload, { status: 200, headers });
}
