// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { extractKnowledgeActions, resolveKnowledgeActionHref } from './knowledgeActions';

describe('extractKnowledgeActions', () => {
    it('extracts single and consecutive button directives and strips them from markdown', () => {
        const input = [
            'Pick up your badge at the **Crew Desk**.',
            '',
            '::button[Venue map]{type="map" url="./map"}',
            '::button[Directions]{type="location" url="https://www.maps.google.com/?q=AnimeCon"}',
        ].join('\n');

        const result = extractKnowledgeActions(input);
        expect(result.markdown).toBe('Pick up your badge at the **Crew Desk**.');
        expect(result.actions).toEqual([
            {
                external: false,
                label: 'Venue map',
                subtitle: 'Venue map',
                type: 'map',
                url: './map',
            },
            {
                external: true,
                label: 'Directions',
                subtitle: 'maps.google.com',
                type: 'location',
                url: 'https://www.maps.google.com/?q=AnimeCon',
            },
        ]);
    });

    it('ignores ::button directives inside fenced code blocks', () => {
        const input = [
            'Example syntax:',
            '',
            '```markdown',
            '::button[Open Map]{type="map" url="/map"}',
            '```',
        ].join('\n');

        const result = extractKnowledgeActions(input);
        expect(result.actions).toEqual([ /* none */ ]);
        expect(result.markdown).toBe(input);
    });

    it('rejects unsafe or relative-traversal URLs and strips malformed directives', () => {
        const input = [
            'Main answer.',
            '',
            '::button[XSS]{type="link" url="javascript:alert(1)"}',
            '::button[Data]{type="link" url="data:text/html,<script>"}',
            '::button[ProtocolRelative]{type="link" url="//evil.example"}',
            '::button[Traversal]{type="link" url="/../admin"}',
            '::button[DotTraversal]{type="link" url="./../admin"}',
            '::button[DotProtocolRelative]{type="link" url=".//evil.example"}',
            '::button[RelativeDot]{type="link" url="../admin"}',
            '::button[MissingUrl]{type="map"}',
        ].join('\n');

        const result = extractKnowledgeActions(input);
        expect(result.actions).toEqual([ /* none */ ]);
        expect(result.markdown).toBe('Main answer.');
    });

    it('preserves recognised type presets, falls back unknown types to link, and honours subtitle', () => {
        const input = [
            '::button[Call Ops]{type="PHONE" url="tel:+31612345678"}',
            '::button[Email Team]{type="email" url="mailto:crew@animecon.nl?subject=Help"}',
            '::button[Ticket]{type="ticket" url="./ticket"}',
            '::button[Schedule]{type="schedule" url="./schedule"}',
            '::button[Info]{type="info" url="./hotel"}',
            '::button[Crew chat]{type="whatsapp" url="https://chat.whatsapp.com/example"}',
            '::button[WhatsApp Ops]{type="whatsapp" url="https://wa.me/31641000722"}',
            '::button[Availability]{type="schedule" url="/registration/{event}/application/availability"}',
            '::button[Custom]{type="unknown" url="https://animecon.nl" subtitle="Official site"}',
        ].join('\n');

        const result = extractKnowledgeActions(input);
        expect(result.markdown).toBe('');
        expect(result.actions).toEqual([
            {
                external: false,
                label: 'Call Ops',
                subtitle: '+31612345678',
                type: 'phone',
                url: 'tel:+31612345678',
            },
            {
                external: false,
                label: 'Email Team',
                subtitle: 'crew@animecon.nl',
                type: 'email',
                url: 'mailto:crew@animecon.nl?subject=Help',
            },
            {
                external: false,
                label: 'Ticket',
                subtitle: 'Your ticket',
                type: 'ticket',
                url: './ticket',
            },
            {
                external: false,
                label: 'Schedule',
                subtitle: 'Your schedule',
                type: 'schedule',
                url: './schedule',
            },
            {
                external: false,
                label: 'Info',
                subtitle: 'Your hotel room',
                type: 'info',
                url: './hotel',
            },
            {
                external: true,
                label: 'Crew chat',
                subtitle: 'chat.whatsapp.com',
                type: 'whatsapp',
                url: 'https://chat.whatsapp.com/example',
            },
            {
                external: true,
                label: 'WhatsApp Ops',
                subtitle: '+31641000722',
                type: 'whatsapp',
                url: 'https://wa.me/31641000722',
            },
            {
                external: false,
                label: 'Availability',
                subtitle: 'Volunteer registration',
                type: 'schedule',
                url: '/registration/{event}/application/availability',
            },
            {
                external: true,
                label: 'Custom',
                subtitle: 'Official site',
                type: 'link',
                url: 'https://animecon.nl',
            },
        ]);
    });
});

describe('resolveKnowledgeActionHref', () => {
    it('resolves ./ relative to /schedule/<event>/, expands {event}, and leaves root/external paths intact', () => {
        expect(resolveKnowledgeActionHref('./map', '2027')).toBe('/schedule/2027/map');
        expect(resolveKnowledgeActionHref('./map?location=42', '2027'))
            .toBe('/schedule/2027/map?location=42');
        expect(resolveKnowledgeActionHref('./', '2027')).toBe('/schedule/2027');
        expect(resolveKnowledgeActionHref('/registration/2027/application/availability', '2027'))
            .toBe('/registration/2027/application/availability');
        expect(resolveKnowledgeActionHref('/registration/{event}/application/availability', '2027'))
            .toBe('/registration/2027/application/availability');
        expect(resolveKnowledgeActionHref('/schedule/{event}/map', '2027'))
            .toBe('/schedule/2027/map');
        expect(resolveKnowledgeActionHref('https://maps.google.com/', '2027'))
            .toBe('https://maps.google.com/');
        expect(resolveKnowledgeActionHref('tel:+31612345678', '2027'))
            .toBe('tel:+31612345678');
    });
});
