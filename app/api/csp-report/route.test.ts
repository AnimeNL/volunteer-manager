// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { NextRequest } from 'next/server';

const { mockRecordErrorLog } = vi.hoisted(() => ({
    mockRecordErrorLog: vi.fn(),
}));

vi.mock('@lib/ErrorLog', async () => {
    const actual = await vi.importActual<typeof import('@lib/ErrorLog')>('@lib/ErrorLog');
    return {
        ...actual,
        RecordErrorLog: mockRecordErrorLog,
    };
});

import { kLogSeverity } from '@lib/ErrorLog';

import { kErrorSource } from '@lib/database';

import { POST } from './route';

function createReportRequest(body: unknown, contentType = 'application/csp-report'): NextRequest {
    const serialized = typeof body === 'string' ? body : JSON.stringify(body);
    return new NextRequest('https://animecon.team/api/csp-report', {
        method: 'POST',
        headers: {
            'content-type': contentType,
        },
        body: serialized,
    });
}

describe('POST /api/csp-report', () => {
    beforeEach(() => {
        mockRecordErrorLog.mockReset();
    });

    it('records legacy application/csp-report payloads and strips query strings', async () => {
        const response = await POST(createReportRequest({
            'csp-report': {
                'blocked-uri': 'https://evil.example/payload.js?token=secret#frag',
                'column-number': 12,
                disposition: 'report',
                'document-uri': 'https://animecon.team/registration?email=alice@example.com',
                'effective-directive': 'script-src-elem',
                'line-number': 42,
                'source-file': 'https://animecon.team/registration?secret=1',
            },
        }));

        expect(response.status).toBe(204);
        expect(mockRecordErrorLog).toHaveBeenCalledTimes(1);
        expect(mockRecordErrorLog).toHaveBeenCalledWith({
            error: {
                name: 'CSPViolationReportOnly',
                message: 'Blocked script-src-elem: https://evil.example/payload.js',
                stack: [
                    'directive: script-src-elem',
                    'blocked-uri: https://evil.example/payload.js',
                    'disposition: report',
                    'source: https://animecon.team/registration:42:12',
                ].join('\n'),
            },
            requestUrl: { pathname: '/registration' },
            severity: kLogSeverity.Warning,
            source: kErrorSource.Client,
        });
    });

    it('records enforced Reporting API csp-violation entries and ignores other types', async () => {
        const response = await POST(createReportRequest([
            {
                type: 'deprecation',
                url: 'https://animecon.team/admin',
                body: { id: 'SomeFeature' },
            },
            {
                type: 'csp-violation',
                url: 'https://animecon.team/admin/system',
                body: {
                    blockedURL: 'inline',
                    disposition: 'enforce',
                    documentURL: 'https://animecon.team/admin/system?tab=logs',
                    effectiveDirective: 'script-src',
                    sample: 'alert(1)',
                },
            },
        ], 'application/reports+json'));

        expect(response.status).toBe(204);
        expect(mockRecordErrorLog).toHaveBeenCalledTimes(1);
        expect(mockRecordErrorLog).toHaveBeenCalledWith({
            error: {
                name: 'CSPViolation',
                message: 'Blocked script-src: inline',
                stack: [
                    'directive: script-src',
                    'blocked-uri: inline',
                    'disposition: enforce',
                    'sample: alert(1)',
                ].join('\n'),
            },
            requestUrl: { pathname: '/admin/system' },
            severity: kLogSeverity.Error,
            source: kErrorSource.Client,
        });
    });

    it('drops browser extension and internal browser scheme violations', async () => {
        const response = await POST(createReportRequest([
            {
                type: 'csp-violation',
                body: {
                    blockedURL: 'chrome-extension://abcdef/inject.js',
                    disposition: 'report',
                    documentURL: 'https://animecon.team/schedule',
                    effectiveDirective: 'script-src',
                },
            },
            {
                type: 'csp-violation',
                body: {
                    blockedURL: 'https://example.com/widget.js',
                    disposition: 'report',
                    documentURL: 'https://animecon.team/schedule',
                    effectiveDirective: 'script-src',
                    sourceFile: 'moz-extension://1234/content.js',
                },
            },
        ], 'application/reports+json'));

        expect(response.status).toBe(204);
        expect(mockRecordErrorLog).not.toHaveBeenCalled();
    });

    it('deduplicates repeated identical violations within the dedup window', async () => {
        const payload = {
            'csp-report': {
                'blocked-uri': 'https://cdn.example/dedup.js',
                disposition: 'report',
                'document-uri': 'https://animecon.team/dedup-test',
                'effective-directive': 'script-src-elem',
            },
        };

        await POST(createReportRequest(payload));
        await POST(createReportRequest(payload));

        expect(mockRecordErrorLog).toHaveBeenCalledTimes(1);
    });

    it('returns 204 without logging for oversized or invalid JSON payloads', async () => {
        const invalidResponse = await POST(createReportRequest('not-valid-json{'));
        expect(invalidResponse.status).toBe(204);

        const oversizedResponse = await POST(createReportRequest('x'.repeat(9_000)));
        expect(oversizedResponse.status).toBe(204);

        expect(mockRecordErrorLog).not.toHaveBeenCalled();
    });
});
