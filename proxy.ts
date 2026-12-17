// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import {
    buildContentSecurityPolicy, buildReportingEndpointsHeader, generateCspNonce,
} from '@lib/ContentSecurityPolicy';

import { kCspNonceHeader, kCspReportPath } from '@lib/ContentSecurityPolicy';

/**
 * Generates a per-request cryptographic CSP nonce and attaches the Content-Security-Policy header
 * to document responses and incoming request headers for Server Component rendering.
 */
export function proxy(request: NextRequest) {
    const nonce = generateCspNonce();
    const isDevelopment = process.env.NODE_ENV === 'development';
    const analyticsEnabled = process.env.APP_ANALYTICS === '1';
    const reportOnly = process.env.APP_CSP_REPORT_ONLY !== '0';

    const headerName = reportOnly
        ? 'Content-Security-Policy-Report-Only'
        : 'Content-Security-Policy';

    const policy = buildContentSecurityPolicy({
        analyticsEnabled,
        isDevelopment,
        nonce,
        reportEndpoint: kCspReportPath,
    });

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(kCspNonceHeader, nonce);
    requestHeaders.set(headerName, policy);

    const response = NextResponse.next({
        request: {
            headers: requestHeaders,
        },
    });

    response.headers.set(headerName, policy);
    response.headers.set('Reporting-Endpoints', buildReportingEndpointsHeader(kCspReportPath));
    return response;
}

export const config = {
    matcher: [
        {
            source:
                '/((?!api|_next/static|_next/image|blob|images|favicon\\.ico|sw\\.js|manifest\\.webmanifest).*)',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
    ],
};
