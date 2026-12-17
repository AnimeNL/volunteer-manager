// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { NextRequest } from 'next/server';

const { mockGetScheduleAccess } = vi.hoisted(() => ({
    mockGetScheduleAccess: vi.fn(),
}));

vi.mock('../../../../lib/access', () => ({
    getScheduleAccess: mockGetScheduleAccess,
}));

import { AccessControl } from '@lib/auth/access';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { GET } from './route';

describe('GET /schedule/[event]/duty-book/photos/[id]/[hash]', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        mockGetScheduleAccess.mockReset();
    });

    it('serves duty book photos with a static sandbox Content-Security-Policy header', async () => {
        mockGetScheduleAccess.mockResolvedValue({
            access: new AccessControl({}),
            event: { id: 1, slug: '2026' },
            eventState: undefined,
            user: { id: 42 },
            volunteers: {
                canSeeDutyBook: () => true,
                canReadHiddenDutyBook: () => false,
            },
        });

        mockConnection.expect('selectOneRow', () => ({
            authorUserId: 42,
            bytes: new Uint8Array([ 0xff, 0xd8, 0xff ]),
            hidden: false,
            isPublic: false,
            mimeType: 'image/jpeg',
            teamId: 1,
        }));

        const request = new NextRequest(
            'https://animecon.team/schedule/2026/duty-book/photos/7/AbCdEf123456');
        const response = await GET(request, {
            params: Promise.resolve({ event: '2026', id: '7', hash: 'AbCdEf123456' }),
        });

        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox");
        expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
        expect(response.headers.get('Content-Type')).toBe('image/jpeg');
    });
});
