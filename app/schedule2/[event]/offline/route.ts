// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { NextRequest } from 'next/server';

import { computeM3ColorScheme } from '../lib/m3ColorScheme';
import { formatDate } from '@lib/Temporal';
import { getVolunteerSchedule } from '../lib/data/volunteerScheduleData';
import { readSetting } from '@lib/Settings';
import { renderOfflineSchedule } from './renderOfflineSchedule';
import { resolveScheduleAccess } from '../lib/access';

import { kDefaultThemeColor } from '../Constants';

/**
 * Regular expression validating a 6-digit RGB hex colour string.
 */
const kHexColorRegex = /^#[0-9a-fA-F]{6}$/;

/**
 * Serves a self-contained pure-HTML schedule snapshot for the signed-in volunteer, intended to be
 * cached by the root service worker (`public/sw.js`) for offline fallback.
 */
export async function GET(
    _request: NextRequest,
    context: RouteContext<'/schedule2/[event]/offline'>): Promise<Response>
{
    const { event: eventSlug } = await context.params;

    const accessResult = await resolveScheduleAccess(eventSlug);
    if (accessResult.status !== 'ok') {
        const status = accessResult.status === 'unauthorized'
            ? 401
            : accessResult.status === 'not-found' ? 404 : 403;

        return new Response(null, {
            status,
            headers: {
                'Cache-Control': 'private, no-store',
            },
        });
    }

    const scheduleContext = accessResult.context;

    const [ schedule, configuredThemeColor ] = await Promise.all([
        getVolunteerSchedule(scheduleContext, scheduleContext.user.id),
        readSetting('theme-color'),
    ]);

    if (!schedule) {
        return new Response(null, {
            status: 404,
            headers: {
                'Cache-Control': 'private, no-store',
            },
        });
    }

    const themeColor = configuredThemeColor && kHexColorRegex.test(configuredThemeColor)
        ? configuredThemeColor
        : kDefaultThemeColor;

    const scheme = computeM3ColorScheme(themeColor);
    const savedAtLabel = formatDate(
        Temporal.Now.zonedDateTimeISO(scheduleContext.event.timeZone), 'ddd HH:mm');

    const html = renderOfflineSchedule({
        eventName: scheduleContext.event.shortName,
        eventSlug: scheduleContext.event.slug,
        savedAtLabel,
        schedule,
        scheme,
    });

    return new Response(html, {
        status: 200,
        headers: {
            'Cache-Control': 'private, no-store',
            'Content-Type': 'text/html; charset=utf-8',
        },
    });
}
