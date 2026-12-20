// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { NextResponse } from 'next/server';

import { getBuildHash } from '@lib/BuildHash';

/**
 * Ensure `/statusz` always reflects runtime metadata such as `SOURCE_COMMIT` and is never
 * statically cached at build time.
 */
export const dynamic = 'force-dynamic';

/**
 * Headers allowing any origin to `fetch()` `/statusz` directly without caching.
 */
const kStatuszHeaders = {
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    'Cross-Origin-Resource-Policy': 'cross-origin',
};

/**
 * Returns lightweight JSON status metadata for healthchecks and deployment verification.
 */
export function GET() {
    return NextResponse.json(
        {
            date: process.env.NEXT_PUBLIC_PROJECT_BUILD_DATE || undefined,
            revision: getBuildHash(),
            version: process.env.NEXT_PUBLIC_PROJECT_VERSION,
            dependencies: {
                mui: process.env.NEXT_PUBLIC_VERSION_MUI,
                'mui-x': process.env.NEXT_PUBLIC_VERSION_MUI_X,
                next: process.env.NEXT_PUBLIC_VERSION_NEXTJS,
                node: process.env.NEXT_PUBLIC_VERSION_NODEJS,
                react: process.env.NEXT_PUBLIC_VERSION_REACT,
            },
        },
        {
            headers: kStatuszHeaders,
        },
    );
}

/**
 * Responds to CORS preflight requests for `/statusz`.
 */
export function OPTIONS() {
    return new NextResponse(null, {
        status: 204,
        headers: kStatuszHeaders,
    });
}
