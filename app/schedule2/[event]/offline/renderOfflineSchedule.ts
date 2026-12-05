// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { M3TonalPalette } from '../lib/m3ColorScheme';
import type { VolunteerScheduleData, VolunteerScheduleEntry } from '../lib/data/volunteerScheduleData';

/**
 * Inputs required to render the self-contained offline schedule HTML page.
 */
export interface OfflineScheduleRenderInput {
    eventName: string;
    eventSlug: string;
    savedAtLabel: string;
    schedule: VolunteerScheduleData;
    scheme: {
        dark: M3TonalPalette;
        light: M3TonalPalette;
    };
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
 * Renders a complete, self-contained HTML5 document (inline CSS, zero framework JS) displaying the
 * signed-in volunteer's schedule for offline fallback in both browsers and installed PWAs.
 */
export function renderOfflineSchedule(input: OfflineScheduleRenderInput): string {
    const { dark, light } = input.scheme;
    const eventName = escapeHtml(input.eventName);
    const savedAt = escapeHtml(input.savedAtLabel);
    const scheduleHref = `/schedule2/${encodeURIComponent(input.eventSlug)}/schedule`;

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

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="${escapeHtml(light.sheet)}">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="${escapeHtml(dark.sheet)}">
<title>Your Schedule — ${eventName}</title>
<style>
:root{
--sheet:${light.sheet};
--card:${light.card};
--primary:${light.primary};
--sec-bg:${light.secondaryContainer};
--sec-fg:${light.onSecondaryContainer};
--fg:${light.onSurface};
--muted:${light.onSurfaceVariant};
--outline:${light.outlineVariant};
--warn-bg:#fff4df;
--warn-fg:#6b4500;
--warn-border:#e7c98b;
}
@media(prefers-color-scheme:dark){:root{
--sheet:${dark.sheet};
--card:${dark.card};
--primary:${dark.primary};
--sec-bg:${dark.secondaryContainer};
--sec-fg:${dark.onSecondaryContainer};
--fg:${dark.onSurface};
--muted:${dark.onSurfaceVariant};
--outline:${dark.outlineVariant};
--warn-bg:#362912;
--warn-fg:#f4cc7e;
--warn-border:#5a441e;
}}
*{box-sizing:border-box}
html,body{margin:0;padding:0;min-height:100%;background:var(--sheet);color:var(--fg);font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:560px;margin:0 auto;padding:calc(16px + env(safe-area-inset-top)) calc(16px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left));display:flex;flex-direction:column;gap:18px;min-height:100dvh}
header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
h1{margin:0;font-size:20px;line-height:1.25;font-weight:700}
.sub{margin-top:2px;font-size:13px;color:var(--muted)}
.pill{background:var(--warn-bg);color:var(--warn-fg);border:1px solid var(--warn-border);border-radius:999px;padding:3px 11px;font-size:12px;font-weight:600;flex-shrink:0}
.day h2{margin:0 0 8px;padding-left:2px;font-size:13px;font-weight:700;color:var(--primary)}
.cards{display:flex;flex-direction:column;gap:8px}
.card{background:var(--card);border-radius:14px;padding:11px 14px;display:flex;flex-direction:column;gap:3px}
.card-fav{background:transparent;border:1px dashed var(--outline);flex-direction:row;align-items:baseline;justify-content:space-between;gap:10px}
.row{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.title{font-weight:600;min-width:0}
.fav-title{font-style:italic;color:var(--muted);min-width:0}
.time{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap;flex-shrink:0}
.meta{font-size:13px;color:var(--muted)}
.empty{color:var(--muted);text-align:center;padding:24px 16px}
footer{margin-top:auto;padding-top:8px;display:flex;flex-direction:column;gap:8px;text-align:center}
.retry{display:block;background:var(--sec-bg);color:var(--sec-fg);border-radius:999px;padding:11px 16px;font-size:14px;font-weight:600;text-decoration:none}
.hint{font-size:12px;color:var(--muted)}
</style>
</head>
<body>
<main>
<header>
<div>
<h1>Your Schedule</h1>
<div class="sub">${eventName} · Saved ${savedAt}</div>
</div>
<span class="pill">Offline</span>
</header>
${daysHtml}
<footer>
<a class="retry" href="${scheduleHref}">Try reconnecting now</a>
<div class="hint">Refreshes automatically when online</div>
</footer>
</main>
<script>addEventListener('online',()=>location.reload());</script>
</body>
</html>`;
}
