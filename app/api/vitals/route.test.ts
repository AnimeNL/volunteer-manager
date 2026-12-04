// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { NextRequest } from 'next/server';

const mockReadSetting = vi.fn();
vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
}));

import { POST } from './route';
import { useMockConnection } from '@lib/database/ConnectionMock';

function createRequest(body: string, headers: Record<string, string> = {}): NextRequest {
    return new NextRequest('https://stewards.team/api/vitals', {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            host: 'stewards.team',
            origin: 'https://stewards.team',
            ...headers,
        },
        body,
    });
}

describe('POST /api/vitals', () => {
    const mockConnection = useMockConnection();
    let currentTimeMs = new Date('2026-06-01T12:00:00Z').getTime();

    beforeEach(() => {
        currentTimeMs += 60_000;
        vi.useFakeTimers();
        vi.setSystemTime(currentTimeMs);

        mockReadSetting.mockReset();
        mockReadSetting.mockResolvedValue(true);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('records a valid batch of Web Vitals and returns 204', async () => {
        let capturedQuery = '';
        let capturedParams: any[] = [];

        mockConnection.expect('insert', (query, params) => {
            capturedQuery = query;
            capturedParams = params;
            return 2;
        });

        const response = await POST(createRequest(JSON.stringify({
            buildHash: 'a1b2c3d',
            deviceType: 'Desktop',
            vitals: [
                {
                    metric: 'FCP',
                    value: 412.5,
                    navigationType: 'navigate',
                    pathname: '/example',
                },
                {
                    metric: 'LCP',
                    value: 1205.2,
                    navigationType: 'soft-navigation',
                    pathname: '/example/details?tab=info',
                },
            ],
        })));

        expect(response.status).toEqual(204);
        expect(capturedQuery).toContain('insert into web_vitals');
        expect(capturedParams).toEqual([
            'stewards.team',
            '/example',
            'FCP',
            412.5,
            'navigate',
            'Desktop',
            'a1b2c3d',
            'stewards.team',
            '/example/details',
            'LCP',
            1205.2,
            'soft-navigation',
            'Desktop',
            'a1b2c3d',
        ]);
    });

    it('accepts "dev" as buildHash and requests without an Origin header', async () => {
        mockConnection.expect('insert', () => 1);

        const request = new NextRequest('http://localhost:3000/api/vitals', {
            method: 'POST',
            headers: { host: 'localhost:3000' },
            body: JSON.stringify({
                buildHash: 'dev',
                deviceType: 'Mobile',
                vitals: [
                    {
                        metric: 'CLS',
                        value: 0.04,
                        navigationType: 'navigate',
                        pathname: '/',
                    },
                ],
            }),
        });

        const response = await POST(request);
        expect(response.status).toEqual(204);
    });

    it('rejects cross-origin requests with 403', async () => {
        const response = await POST(createRequest(
            JSON.stringify({
                buildHash: 'dev',
                deviceType: 'Desktop',
                vitals: [
                    { metric: 'FCP', value: 100, navigationType: 'navigate', pathname: '/' },
                ],
            }),
            { origin: 'https://evil.example' },
        ));

        expect(response.status).toEqual(403);
    });

    it('rejects malformed JSON and invalid payloads with 400', async () => {
        const badJson = await POST(createRequest('not-json'));
        expect(badJson.status).toEqual(400);

        const badHash = await POST(createRequest(JSON.stringify({
            buildHash: 'invalid-hash',
            deviceType: 'Desktop',
            vitals: [
                { metric: 'FCP', value: 100, navigationType: 'navigate', pathname: '/' },
            ],
        })));
        expect(badHash.status).toEqual(400);

        const emptyBatch = await POST(createRequest(JSON.stringify({
            buildHash: 'dev',
            deviceType: 'Desktop',
            vitals: [],
        })));
        expect(emptyBatch.status).toEqual(400);

        const negativeValue = await POST(createRequest(JSON.stringify({
            buildHash: 'dev',
            deviceType: 'Desktop',
            vitals: [
                { metric: 'INP', value: -5, navigationType: 'navigate', pathname: '/admin' },
            ],
        })));
        expect(negativeValue.status).toEqual(400);
    });

    it('silently ignores beacons when web-vitals-reporting is disabled', async () => {
        mockReadSetting.mockResolvedValueOnce(false);

        const response = await POST(createRequest(JSON.stringify({
            buildHash: 'a1b2c3d',
            deviceType: 'Desktop',
            vitals: [
                { metric: 'FCP', value: 100, navigationType: 'navigate', pathname: '/' },
            ],
        })));

        expect(response.status).toEqual(204);
        expect(mockReadSetting).toHaveBeenCalledWith('web-vitals-reporting');
    });

    it('caps accepted rows at 30 per minute and resets on the next window', async () => {
        const makeBatch = (count: number) => JSON.stringify({
            buildHash: 'a1b2c3d',
            deviceType: 'Desktop',
            vitals: Array.from({ length: count }, () => ({
                metric: 'FCP',
                value: 100,
                navigationType: 'navigate',
                pathname: '/',
            })),
        });

        let insertedRows = 0;
        mockConnection.expect('insert', (_query, params) => {
            insertedRows = params.length / 7;
            return insertedRows;
        });

        // A batch of 40 exceeds the 30/min budget and is truncated to 30 rows.
        const first = await POST(createRequest(makeBatch(40)));
        expect(first.status).toEqual(204);
        expect(insertedRows).toEqual(30);

        // Subsequent requests within the same minute are dropped without touching the database.
        const dropped = await POST(createRequest(makeBatch(5)));
        expect(dropped.status).toEqual(204);

        // Once the minute elapses, new rows are accepted again.
        currentTimeMs += 60_000;
        vi.setSystemTime(currentTimeMs);
        mockConnection.expect('insert', (_query, params) => {
            insertedRows = params.length / 7;
            return insertedRows;
        });

        const afterReset = await POST(createRequest(makeBatch(2)));
        expect(afterReset.status).toEqual(204);
        expect(insertedRows).toEqual(2);
    });
});
