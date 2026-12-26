// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { M3ColorScheme } from '../lib/m3ColorScheme';
import type { VolunteerScheduleData, VolunteerScheduleEntry } from '../volunteers/VolunteerDirectory';
import { getSchedulePath } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';
import offlineScheduleTemplate from './offlineSchedule.html?raw';

/**
 * Inputs required to render the self-contained offline schedule HTML page.
 */
interface OfflineScheduleRenderInput {
    emergencyHref?: string;
    eventName: string;
    eventSlug: string;
    nonce?: string;
    savedAtLabel: string;
    schedule: VolunteerScheduleData;
    scheme: M3ColorScheme;
}

const kSafeHelpHrefPattern = /^(?:tel:|https?:)/i;
const kTemplatePlaceholderPattern = /\/\*\s*\{\{(\w+)\}\}\s*\*\/|\{\{(\w+)\}\}/g;
const kHtmlEscapePattern = /[&<>"']/g;
const kHtmlEscapeMap: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
};

/**
 * Renders the "Need help?" phone button when `emergencyHref` uses a safe `tel:`, `http:`, or
 * `https:` URI scheme, or an empty string otherwise.
 */
function renderHelpButton(emergencyHref?: string): string {
    const trimmed = emergencyHref?.trim();
    if (!trimmed || !kSafeHelpHrefPattern.test(trimmed))
        return '';

    return `<a class="help" href="${escapeHtml(trimmed)}">Need help? Call Operations</a>`;
}

/**
 * Escapes HTML special characters so untrusted strings can be interpolated safely into text nodes
 * and attribute values.
 */
export function escapeHtml(value: string): string {
    return value.replace(kHtmlEscapePattern, ch => kHtmlEscapeMap[ch]);
}

/**
 * Renders the expandable colleague list for a shift card, or an empty string when none exist.
 */
function renderColleagues(entry: VolunteerScheduleEntry): string {
    if (entry.type !== 'shift')
        return '';

    const colleagues = entry.shiftDetails?.colleagues
        .map(person => person.name.trim())
        .filter(Boolean);

    if (!colleagues || colleagues.length === 0)
        return '';

    const label = pluralize(colleagues.length, 'colleague');

    return (
        '<details class="colleagues">' +
            `<summary><span>${label}</span><span class="chev">&#9662;</span></summary>` +
            `<div class="colleagues-list">${escapeHtml(colleagues.join(', '))}</div>` +
        '</details>'
    );
}

/**
 * Renders a single schedule entry (assigned shift or favourited programme event).
 */
function renderEntry(entry: VolunteerScheduleEntry): string {
    const title = escapeHtml(entry.title);
    const time = escapeHtml(entry.time);

    if (entry.type === 'favourite') {
        const location = entry.location?.trim();
        const locationHtml = location ? `<div class="meta">${escapeHtml(location)}</div>` : '';

        return (
            '<div class="card card-fav">' +
                '<div class="row">' +
                    `<span class="fav-title">&#9733; ${title}</span>` +
                    `<span class="time">${time}</span>` +
                '</div>' +
                locationHtml +
            '</div>'
        );
    }

    const location = entry.shiftDetails?.location?.label?.trim();
    const locationHtml = location ? `<div class="meta">${escapeHtml(location)}</div>` : '';
    const colleaguesHtml = renderColleagues(entry);

    return (
        '<div class="card">' +
            '<div class="row">' +
                `<strong class="title">${title}</strong>` +
                `<span class="time">${time}</span>` +
            '</div>' +
            locationHtml +
            colleaguesHtml +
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
        kTemplatePlaceholderPattern,
        (_, commentKey: string | undefined, plainKey: string | undefined) =>
            values[commentKey ?? plainKey ?? ''] ?? '');
}

/**
 * Renders a complete, self-contained HTML5 document (inline CSS, zero framework JS) displaying the
 * signed-in volunteer's schedule for offline fallback in both browsers and installed PWAs.
 */
export function renderOfflineSchedule(input: OfflineScheduleRenderInput): string {
    const { dark, light } = input.scheme;

    const emptyMessage = !input.schedule.hasScheduledTeam
        ? 'Nothing planned yet. Star events in the programme to build your schedule.'
        : 'Your shifts haven’t been scheduled yet.';

    const daysHtml = input.schedule.days.length > 0
        ? input.schedule.days.map(day => (
            '<section class="day">' +
                `<h2>${escapeHtml(day.label)}</h2>` +
                '<div class="cards">' +
                    day.entries.map(renderEntry).join('') +
                '</div>' +
            '</section>'
        )).join('')
        : `<div class="card empty">${emptyMessage}</div>`;

    return fillTemplate(offlineScheduleTemplate, {
        darkThemeColor: escapeHtml(dark.sheet),
        daysHtml,
        eventName: escapeHtml(input.eventName),
        helpButtonHtml: renderHelpButton(input.emergencyHref),
        lightThemeColor: escapeHtml(light.sheet),
        nonce: escapeHtml(input.nonce ?? ''),
        savedAt: escapeHtml(input.savedAtLabel),
        scheduleHref: getSchedulePath(encodeURIComponent(input.eventSlug), '/schedule'),
        themeStyles: renderThemeStyles(input.scheme),
    });
}
