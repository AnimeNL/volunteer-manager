// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { NextRequest } from 'next/server';

import { canAccessSchedulePortal } from '../lib/access';
import { formatShiftLocationLabel } from '../lib/programTime';
import { getAuthenticationContextForUserId } from '@lib/auth';
import { getEvent } from '@lib/cache';
import { getEventState } from '@lib/event';
import { getFavouritedActivityIds } from '../lib/favourites';
import { parsePositiveId } from '../lib/format';
import { readSettings } from '@lib/Settings';
import { verifyCalendarSubscriptionToken } from './icsToken';
import db, { tUsers } from '@lib/database';

const kDefaultRefreshMinutes = 15;
const kMaxCacheAgeSeconds = 300;
const kMaxOctetsPerLine = 75;

const kIcsUtcStripPattern = /[-:]/g;
const kIcsUtcMillisPattern = /\.\d{3}/;
const kIcsEscapePattern = /[\\;,]|\r?\n/g;
const kIcsEscapeMap: Record<string, string> = {
    '\\': '\\\\',
    ';': '\\;',
    ',': '\\,',
};

interface CalendarEventEntry {
    description?: string;
    endMs: number;
    location?: string;
    startMs: number;
    summary: string;
    uid: string;
}

function formatIcsUtc(epochMs: number): string {
    return new Date(epochMs).toISOString()
        .replace(kIcsUtcStripPattern, '')
        .replace(kIcsUtcMillisPattern, '');
}

function escapeIcsText(value: string): string {
    return value.replace(kIcsEscapePattern, match => kIcsEscapeMap[match] ?? '\\n');
}

/**
 * Folds a single iCalendar content line at 75 UTF-8 octets per RFC 5545 §3.1.
 */
function foldIcsLine(line: string): string {
    if (Buffer.byteLength(line, 'utf8') <= kMaxOctetsPerLine)
        return line;

    const chunks: string[] = [];
    let current = '';
    let currentBytes = 0;

    for (const char of line) {
        const charBytes = Buffer.byteLength(char, 'utf8');
        const limit = chunks.length === 0 ? kMaxOctetsPerLine : kMaxOctetsPerLine - 1;
        if (currentBytes + charBytes > limit && current.length > 0) {
            chunks.push(current);
            current = char;
            currentBytes = charBytes;
        } else {
            current += char;
            currentBytes += charBytes;
        }
    }

    if (current.length > 0)
        chunks.push(current);

    return chunks.join('\r\n ');
}

function renderIcsCalendar(
    calendarName: string,
    refreshMinutes: number,
    entries: readonly CalendarEventEntry[]): string
{
    const stamp = formatIcsUtc(Date.now());
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//AnimeCon//Volunteer Manager//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
        `REFRESH-INTERVAL;VALUE=DURATION:PT${refreshMinutes}M`,
        `X-PUBLISHED-TTL:PT${refreshMinutes}M`,
    ];

    for (const entry of entries) {
        lines.push(
            'BEGIN:VEVENT',
            `UID:${entry.uid}`,
            `DTSTAMP:${stamp}`,
            `DTSTART:${formatIcsUtc(entry.startMs)}`,
            `DTEND:${formatIcsUtc(entry.endMs)}`,
            `SUMMARY:${escapeIcsText(entry.summary)}`,
        );

        if (entry.location)
            lines.push(`LOCATION:${escapeIcsText(entry.location)}`);
        if (entry.description)
            lines.push(`DESCRIPTION:${escapeIcsText(entry.description)}`);

        lines.push('END:VEVENT');
    }

    lines.push('END:VCALENDAR');
    return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/**
 * Serves a live RFC 5545 ICS calendar feed for an authenticated volunteer's shifts (and optionally
 * their favourited programme events), authorised via a stateless HMAC token.
 */
export async function GET(
    request: NextRequest,
    context: RouteContext<'/schedule/[event]/ics'>): Promise<Response>
{
    const [ { event: eventSlug }, settings ] = await Promise.all([
        context.params,
        readSettings([
            'schedule-calendar-refresh-minutes',
            'schedule-enable-calendar-subscription',
        ]),
    ]);

    if (!settings['schedule-enable-calendar-subscription'])
        return new Response(null, { status: 404 });

    const { searchParams } = request.nextUrl;
    const userId = parsePositiveId(searchParams.get('u') ?? '');
    const token = searchParams.get('t') ?? '';
    const includeFavourites = searchParams.get('f') === '1';

    if (!userId || !token)
        return new Response(null, { status: 401 });

    const [ sessionToken, event, authenticationContext ] = await Promise.all([
        db.selectFrom(tUsers)
            .where(tUsers.userId.equals(userId)
                .and(tUsers.activated.equals(true))
                .and(tUsers.anonymized.isNull()))
            .selectOneColumn(tUsers.sessionToken)
            .executeSelectNoneOrOne(),
        getEvent(eventSlug),
        getAuthenticationContextForUserId(userId),
    ]);

    if (sessionToken === null ||
        !verifyCalendarSubscriptionToken(eventSlug, userId, sessionToken, token))
    {
        return new Response(null, { status: 401 });
    }

    if (!event)
        return new Response(null, { status: 404 });

    if (!authenticationContext.user)
        return new Response(null, { status: 401 });

    const hasScheduleAccessOverride = authenticationContext.access.can('event.schedule.access', {
        event: event.slug,
    });
    const hasEventMembership = (authenticationContext.events.get(event.slug)?.size ?? 0) > 0;
    if (!hasScheduleAccessOverride && !hasEventMembership)
        return new Response(null, { status: 403 });

    const [ eventState, favouriteIds ] = await Promise.all([
        getEventState(event),
        includeFavourites ? getFavouritedActivityIds(event.id, userId) : Promise.resolve(undefined),
    ]);

    const wallClockNow = Temporal.Now.zonedDateTimeISO();
    const canViewPortal = canAccessSchedulePortal(
        authenticationContext, event, eventState, wallClockNow);
    const entries: CalendarEventEntry[] = [];

    if (canViewPortal && eventState) {
        for (const assignment of eventState.shifts.getAssignmentsForVolunteer(userId)) {
            const shift = eventState.shifts.getShift(assignment.shiftId);
            if (!shift)
                continue;

            entries.push({
                description: shift.description?.trim() || undefined,
                endMs: assignment.endMs,
                location: formatShiftLocationLabel(eventState, shift),
                startMs: assignment.startMs,
                summary: shift.name,
                uid: `shift-${assignment.id}@animecon.nl`,
            });
        }

        if (favouriteIds) {
            const program = eventState.scheduleProgram;

            for (const activityId of favouriteIds) {
                const activity = program.getActivity(activityId);
                if (!activity?.visible)
                    continue;

                for (const timeslot of program.getTimeslotsForActivity(activityId)) {
                    entries.push({
                        endMs: timeslot.endMs,
                        location: program.getLocation(timeslot.locationId)?.name,
                        startMs: timeslot.startMs,
                        summary: activity.title,
                        uid: `timeslot-${timeslot.id}@animecon.nl`,
                    });
                }
            }
        }
    }

    const refreshMinutes = Math.max(
        1, Math.round(settings['schedule-calendar-refresh-minutes'] ?? kDefaultRefreshMinutes));
    const body = renderIcsCalendar(event.shortName, refreshMinutes, entries);

    return new Response(body, {
        status: 200,
        headers: {
            'Cache-Control':
                `private, max-age=${Math.min(refreshMinutes * 60, kMaxCacheAgeSeconds)}`,
            'Content-Disposition': `inline; filename="${event.slug}.ics"`,
            'Content-Type': 'text/calendar; charset=utf-8',
        },
    });
}
