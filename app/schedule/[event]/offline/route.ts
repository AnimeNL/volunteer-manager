// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { NextRequest } from 'next/server';

import { VolunteerDirectory } from '../volunteers/VolunteerDirectory';
import { computeM3ColorScheme, resolveThemeColor } from '../lib/m3ColorScheme';
import { formatDate } from '@lib/Temporal';
import { readSettings } from '@lib/Settings';
import { renderOfflineSchedule } from './renderOfflineSchedule';
import { resolveScheduleAccess } from '../lib/access';

import { kCspNonceHeader } from '@lib/ContentSecurityPolicy';

const kNoStoreHeaders = {
    'Cache-Control': 'private, no-store',
};

function emptyResponse(status: number): Response {
    return new Response(null, { status, headers: kNoStoreHeaders });
}

/**
 * Serves a self-contained pure-HTML schedule snapshot for the signed-in volunteer, intended to be
 * cached by the root service worker (`public/sw.js`) for offline fallback.
 */
export async function GET(
    request: NextRequest,
    context: RouteContext<'/schedule/[event]/offline'>): Promise<Response>
{
    const { event: eventSlug } = await context.params;

    const accessResult = await resolveScheduleAccess(eventSlug);
    if (accessResult.status !== 'ok') {
        const status = accessResult.status === 'unauthorized'
            ? 401
            : accessResult.status === 'not-found' ? 404 : 403;

        return emptyResponse(status);
    }

    const scheduleContext = accessResult.context;

    const [ schedule, settings ] = await Promise.all([
        new VolunteerDirectory(scheduleContext).getSchedule(scheduleContext.user.id),
        readSettings([ 'schedule-emergency-phone-number', 'theme-color' ]),
    ]);

    if (!schedule)
        return emptyResponse(404);

    const emergencyHref = settings['schedule-emergency-phone-number']?.trim() || undefined;
    const nonce = request.headers.get(kCspNonceHeader) ?? undefined;
    const scheme = computeM3ColorScheme(resolveThemeColor(settings['theme-color']));
    const savedAtLabel = formatDate(scheduleContext.currentTime, 'ddd HH:mm');

    const html = renderOfflineSchedule({
        emergencyHref,
        eventName: scheduleContext.event.shortName,
        eventSlug: scheduleContext.event.slug,
        nonce,
        savedAtLabel,
        schedule,
        scheme,
    });

    return new Response(html, {
        status: 200,
        headers: {
            ...kNoStoreHeaders,
            'Content-Type': 'text/html; charset=utf-8',
        },
    });
}
