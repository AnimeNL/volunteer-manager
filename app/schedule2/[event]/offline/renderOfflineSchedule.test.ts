// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { VolunteerScheduleData } from '../volunteers/volunteerScheduleData';
import { computeM3ColorScheme } from '../lib/m3ColorScheme';
import { escapeHtml, renderOfflineSchedule } from './renderOfflineSchedule';

import { kDefaultThemeColor } from '../Constants';

describe('renderOfflineSchedule', () => {
    const scheme = computeM3ColorScheme(kDefaultThemeColor);

    function createSchedule(overrides?: Partial<VolunteerScheduleData>): VolunteerScheduleData {
        return {
            accessLevel: 'full',
            canEditAvatar: true,
            days: [
                {
                    dateKey: '2026-06-12',
                    isPast: false,
                    label: 'Friday, 12 June',
                    showPastDivider: false,
                    entries: [
                        {
                            assignmentId: 101,
                            type: 'shift',
                            title: 'Main Stage Doors',
                            time: '15:00–17:00',
                            startMs: 1000,
                            endMs: 2000,
                            isPast: false,
                            progress: undefined,
                            state: 'default',
                            shiftDetails: {
                                after: [],
                                colleagues: [
                                    { id: 2, isCrossTeam: false, name: 'Max' },
                                    { id: 3, isCrossTeam: false, name: 'Lotte' },
                                ],
                                location: { id: 10, label: 'Amazon Room' },
                            },
                        },
                        {
                            activityId: 201,
                            timeslotId: 201,
                            type: 'favourite',
                            title: 'Opening Ceremony',
                            time: '19:00–20:00',
                            startMs: 3000,
                            endMs: 4000,
                            isPast: false,
                            progress: undefined,
                            state: 'default',
                        },
                    ],
                },
            ],
            hasFavourites: true,
            hasShifts: true,
            id: 1,
            isSelf: true,
            name: 'Sara de Vries',
            notes: [],
            subtitle: 'Stewards',
            ...overrides,
        };
    }

    it('renders shifts, location, colleagues, favourites, and the reconnect listener', () => {
        const html = renderOfflineSchedule({
            eventName: 'AnimeCon 2026',
            eventSlug: '2026',
            savedAtLabel: 'Fri 14:20',
            schedule: createSchedule(),
            scheme,
        });

        expect(html).toContain('<!DOCTYPE html>');
        expect(html).toContain(`--sheet:${scheme.light.sheet};`);
        expect(html).toContain('.card-fav');
        expect(html).not.toContain('{{');
        expect(html).toContain('AnimeCon 2026 · Saved Fri 14:20');
        expect(html).toContain('Friday, 12 June');
        expect(html).toContain('Main Stage Doors');
        expect(html).toContain('15:00–17:00');
        expect(html).toContain('<div class="meta">Amazon Room</div>');
        expect(html).toContain('<details class="colleagues">');
        expect(html).toContain('<span>2 colleagues</span>');
        expect(html).toContain('<div class="colleagues-list">Max, Lotte</div>');
        expect(html).toContain('&#9733; Opening Ceremony');
        expect(html).toContain('href="/schedule2/2026/schedule"');
        expect(html).toContain("addEventListener('online',()=>location.reload())");
    });

    it('renders an empty state when no shifts or favourites are present', () => {
        const html = renderOfflineSchedule({
            eventName: 'AnimeCon 2026',
            eventSlug: '2026',
            savedAtLabel: 'Fri 14:20',
            schedule: createSchedule({ days: [], hasFavourites: false, hasShifts: false }),
            scheme,
        });

        expect(html).toContain('Your shifts haven&#39;t been scheduled yet.');
    });

    it('escapes HTML special characters in titles, locations, and event names', () => {
        expect(escapeHtml('<script>"x"&\'y\'</script>')).toBe(
            '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;');

        const html = renderOfflineSchedule({
            eventName: 'AnimeCon <2026>',
            eventSlug: '2026',
            savedAtLabel: 'Fri 14:20',
            schedule: createSchedule({
                days: [
                    {
                        dateKey: '2026-06-12',
                        isPast: false,
                        label: 'Friday',
                        showPastDivider: false,
                        entries: [
                            {
                                assignmentId: 1,
                                type: 'shift',
                                title: 'Doors <A&B>',
                                time: '10:00–12:00',
                                startMs: 1,
                                endMs: 2,
                                isPast: false,
                                progress: undefined,
                                state: 'default',
                                shiftDetails: {
                                    after: [],
                                    colleagues: [],
                                    location: { label: 'Hall "1"' },
                                },
                            },
                        ],
                    },
                ],
            }),
            scheme,
        });

        expect(html).toContain('AnimeCon &lt;2026&gt;');
        expect(html).toContain('Doors &lt;A&amp;B&gt;');
        expect(html).toContain('Hall &quot;1&quot;');
        expect(html).not.toContain('Doors <A&B>');
    });
});
