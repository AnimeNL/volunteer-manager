// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { VolunteerScheduleData } from '../volunteers/VolunteerDirectory';
import { computeM3ColorScheme } from '../lib/m3ColorScheme';
import { escapeHtml, renderOfflineSchedule } from './renderOfflineSchedule';

import { kDefaultThemeColor } from '../Constants';

describe('renderOfflineSchedule', () => {
    const scheme = computeM3ColorScheme(kDefaultThemeColor);

    function renderWith(options: {
        emergencyHref?: string;
        eventName?: string;
        days?: VolunteerScheduleData['days'];
        nonce?: string;
    } = {}): string {
        return renderOfflineSchedule({
            emergencyHref: options.emergencyHref,
            eventName: options.eventName ?? 'AnimeCon 2026',
            eventSlug: '2026',
            nonce: options.nonce,
            savedAtLabel: 'Friday 14:20',
            schedule: {
                accessLevel: 'full',
                canEditAvatar: true,
                days: options.days ?? [],
                hasFavourites: false,
                hasScheduledTeam: false,
                hasShifts: false,
                id: 1,
                isSelf: true,
                name: 'Sara de Vries',
                notes: [],
                subtitle: 'Stewards',
            },
            scheme,
        });
    }

    it('escapes HTML special characters in titles, locations, and event names', () => {
        expect(escapeHtml('<script>"x"&\'y\'</script>')).toBe(
            '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;');

        const html = renderWith({
            eventName: 'AnimeCon <2026>',
            days: [ {
                dateKey: '2026-06-12',
                isPast: false,
                label: 'Friday',
                showPastDivider: false,
                entries: [ {
                    assignmentId: 1,
                    type: 'shift',
                    title: 'Doors <A&B>',
                    time: '10:00–12:00',
                    startMs: 1,
                    endMs: 2,
                    isPast: false,
                    progress: undefined,
                    state: 'default',
                    shiftDetails: { after: [], colleagues: [], location: { label: 'Hall "1"' } },
                } ],
            } ],
        });

        expect(html).toContain('AnimeCon &lt;2026&gt;');
        expect(html).toContain('Doors &lt;A&amp;B&gt;');
        expect(html).toContain('Hall &quot;1&quot;');
        expect(html).not.toContain('Doors <A&B>');
    });

    it('renders the Need help phone button only for safe, configured URIs', () => {
        expect(renderWith({ emergencyHref: 'tel:+31612345678' }))
            .toContain('<a class="help" href="tel:+31612345678">Need help?');
        expect(renderWith()).not.toContain('class="help"');

        const unsafe = renderWith({ emergencyHref: 'javascript:alert(1)' });
        expect(unsafe).not.toContain('class="help"');
        expect(unsafe).not.toContain('javascript:');
    });

    it('attaches the CSP nonce to inline style and script tags when provided', () => {
        const withNonce = renderWith({ nonce: 'abc123+/' });
        expect(withNonce).toContain('<style nonce="abc123+/">');
        expect(withNonce).toContain('<script nonce="abc123+/">');

        const withoutNonce = renderWith();
        expect(withoutNonce).toContain('<style nonce="">');
        expect(withoutNonce).toContain('<script nonce="">');
    });

    it('renders escaped location subtitles on favourited event cards when present', () => {
        const html = renderWith({
            days: [ {
                dateKey: '2026-06-12',
                isPast: false,
                label: 'Friday',
                showPastDivider: false,
                entries: [
                    {
                        activityId: 500,
                        endMs: 2,
                        isPast: false,
                        location: 'Theatre & <Main>',
                        progress: undefined,
                        startMs: 1,
                        state: 'default',
                        time: '14:00–15:00',
                        timeslotId: 900,
                        title: 'Opening <Show>',
                        type: 'favourite',
                    },
                    {
                        activityId: 501,
                        endMs: 4,
                        isPast: false,
                        progress: undefined,
                        startMs: 3,
                        state: 'default',
                        time: '15:00–16:00',
                        timeslotId: 901,
                        title: 'Unlocated Event',
                        type: 'favourite',
                    },
                ],
            } ],
        });

        expect(html).toContain(
            '<div class="card card-fav"><div class="row">' +
            '<span class="fav-title">&#9733; Opening &lt;Show&gt;</span>' +
            '<span class="time">14:00–15:00</span></div>' +
            '<div class="meta">Theatre &amp; &lt;Main&gt;</div></div>');
        expect(html).toContain(
            '<div class="card card-fav"><div class="row">' +
            '<span class="fav-title">&#9733; Unlocated Event</span>' +
            '<span class="time">15:00–16:00</span></div></div>');
    });
});
