// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { NextRequest } from 'next/server';

import { Cache } from '@lib/cache';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { kFileType } from '@lib/database';

import { GET } from './route';

describe('GET /blob/[[...hash]]', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        Cache.getInstance('Blob').clear();
    });

    it('serves blobs with a static sandbox Content-Security-Policy header', async () => {
        mockConnection.expect('selectOneRow', () => ({
            bytes: new Uint8Array([ 0x89, 0x50, 0x4e, 0x47 ]),
            mimeType: 'image/png',
        }));

        const request = new NextRequest('https://animecon.team/blob/AbCdEf123456.png');
        const response = await GET(request, {
            params: Promise.resolve({ hash: [ 'AbCdEf123456.png' ] }),
        });

        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'none'; sandbox");
        expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
        expect(response.headers.get('Content-Type')).toBe('image/png');
    });

    it('restricts lookups to public blob file types and excludes private Duty Book photos',
        async () => {
            let capturedParams: unknown[] = [];

            mockConnection.expect('selectOneRow', (_query, params) => {
                capturedParams = params;
                return undefined;
            });

            const request = new NextRequest('https://animecon.team/blob/ZyXwVu987654.png');
            await expect(GET(request, {
                params: Promise.resolve({ hash: [ 'ZyXwVu987654.png' ] }),
            })).rejects.toThrow();

            expect(capturedParams).toContain(kFileType.Avatar);
            expect(capturedParams).toContain(kFileType.EventIdentity);
            expect(capturedParams).toContain(kFileType.EventMap);
            expect(capturedParams).not.toContain(kFileType.DutyBookPhoto);
            expect(Cache.getInstance('Blob').get('ZyXwVu987654')).toBeUndefined();
        });
});
