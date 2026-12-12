// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { M3ColorScheme } from '../lib/m3ColorScheme';
import type { VolunteerScheduleData, VolunteerScheduleEntry } from '../volunteers/volunteerScheduleData';
import { getSchedulePath } from '../lib/navigationTypes';
import offlineScheduleTemplate from './offlineSchedule.html?raw';

/**
 * Inputs required to render the self-contained offline schedule HTML page.
 */
export interface OfflineScheduleRenderInput {
    eventName: string;
    eventSlug: string;
    savedAtLabel: string;
    schedule: VolunteerScheduleData;
    scheme: M3ColorScheme;
}

/**
 * Escapes HTML special characters so untrusted strings can be interpolated safely into text nodes
 * and attribute values.
 */
export function escapeHtml(value: string): string {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

/**
 * Formats the secondary metadata line (`Location · Colleagues`) for a shift card.
 */
function formatShiftMeta(entry: VolunteerScheduleEntry): string | undefined {
    const parts: string[] = [];

    const location = entry.shiftDetails?.location?.label?.trim();
    if (location)
        parts.push(location);

    const colleagues = entry.shiftDetails?.colleagues
        .map(person => person.name.trim())
        .filter(Boolean);

    if (colleagues && colleagues.length > 0)
        parts.push(colleagues.join(', '));

    return parts.length > 0 ? parts.join(' · ') : undefined;
}

/**
 * Renders a single schedule entry (assigned shift or favourited program event).
 */
function renderEntry(entry: VolunteerScheduleEntry): string {
    const title = escapeHtml(entry.title);
    const time = escapeHtml(entry.time);

    if (entry.type === 'favourite') {
        return (
            '<div class="card card-fav">' +
                `<span class="fav-title">&#9733; ${title}</span>` +
                `<span class="time">${time}</span>` +
            '</div>'
        );
    }

    const meta = formatShiftMeta(entry);
    const metaHtml = meta ? `<div class="meta">${escapeHtml(meta)}</div>` : '';

    return (
        '<div class="card">' +
            '<div class="row">' +
                `<strong class="title">${title}</strong>` +
                `<span class="time">${time}</span>` +
            '</div>' +
            metaHtml +
        '</div>'
    );
}

/**
 * Builds the light and dark CSS custom-property declarations for the event's Material 3 palette.
 */
function renderThemeStyles(scheme: M3ColorScheme): string {
    const formatPalette = (palette: M3ColorScheme['light']) => [
        `--sheet:${palette.sheet};`,
        `--card:${palette.card};`,
        `--primary:${palette.primary};`,
        `--sec-bg:${palette.secondaryContainer};`,
        `--sec-fg:${palette.onSecondaryContainer};`,
        `--fg:${palette.onSurface};`,
        `--muted:${palette.onSurfaceVariant};`,
        `--outline:${palette.outlineVariant};`,
    ].join('');

    return (
        `:root{${formatPalette(scheme.light)}}\n` +
        `@media(prefers-color-scheme:dark){:root{${formatPalette(scheme.dark)}}}`
    );
}

/**
 * Replaces `{{key}}` (and CSS-comment-wrapped `/* {{key}} *\/`) placeholders in a single pass.
 */
function fillTemplate(template: string, values: Record<string, string>): string {
    return template.replace(
        /\/\*\s*\{\{(\w+)\}\}\s*\*\/|\{\{(\w+)\}\}/g,
        (_, commentKey: string | undefined, plainKey: string | undefined) =>
            values[commentKey ?? plainKey ?? ''] ?? '');
}

/**
 * Renders a complete, self-contained HTML5 document (inline CSS, zero framework JS) displaying the
 * signed-in volunteer's schedule for offline fallback in both browsers and installed PWAs.
 */
export function renderOfflineSchedule(input: OfflineScheduleRenderInput): string {
    const { dark, light } = input.scheme;

    const daysHtml = input.schedule.days.length > 0
        ? input.schedule.days.map(day => (
            '<section class="day">' +
                `<h2>${escapeHtml(day.label)}</h2>` +
                '<div class="cards">' +
                    day.entries.map(renderEntry).join('') +
                '</div>' +
            '</section>'
        )).join('')
        : '<div class="card empty">Your shifts haven&#39;t been scheduled yet.</div>';

    return fillTemplate(offlineScheduleTemplate, {
        darkThemeColor: escapeHtml(dark.sheet),
        daysHtml,
        eventName: escapeHtml(input.eventName),
        lightThemeColor: escapeHtml(light.sheet),
        savedAt: escapeHtml(input.savedAtLabel),
        scheduleHref: getSchedulePath(encodeURIComponent(input.eventSlug), '/schedule'),
        themeStyles: renderThemeStyles(input.scheme),
    });
}
