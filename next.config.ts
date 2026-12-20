// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { NextConfig } from 'next';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import nextPackage from 'next/package.json' with { type: 'json' };
import muiMaterialPackage from '@mui/material/package.json' with { type: 'json' };
import muiDataGridPremiumPackage from '@mui/x-data-grid-premium/package.json' with { type: 'json' };
import reactPackage from 'react/package.json' with { type: 'json' };
import volunteerManagerPackage from './package.json' with { type: 'json' };

const isProductionBuild = Boolean(process.env.NEXT_BUILD_STANDALONE);
const hasTimelinePackage = existsSync(
    join(process.cwd(), 'node_modules/@AnimeNL/volunteer-manager-timeline/package.json'));

const nextConfig: NextConfig = {
    allowedDevOrigins: [ '192.168.19.96', 'localhost' ],
    devIndicators: {
        position: 'bottom-right',
    },
    distDir: process.env.NEXT_DIST_DIR || '.next',
    enablePrerenderSourceMaps: isProductionBuild,
    env: {
        // Information about the project, sourced from the package.json file:
        NEXT_PUBLIC_PROJECT_BUILD_DATE: new Date().toISOString(),
        NEXT_PUBLIC_PROJECT_DESCRIPTION: volunteerManagerPackage.description,
        NEXT_PUBLIC_PROJECT_HOMEPAGE: volunteerManagerPackage.homepage,
        NEXT_PUBLIC_PROJECT_VERSION: volunteerManagerPackage.version,

        // Information about the project's dependencies, sourced from their package.json files:
        NEXT_PUBLIC_VERSION_MUI: muiMaterialPackage.version,
        NEXT_PUBLIC_VERSION_MUI_X: muiDataGridPremiumPackage.version,
        NEXT_PUBLIC_VERSION_NEXTJS: nextPackage.version,
        NEXT_PUBLIC_VERSION_NODEJS: process.versions.node,
        NEXT_PUBLIC_VERSION_REACT: reactPackage.version,
    },
    experimental: {
        // https://nextjs.org/blog/next-15-1#forbidden-and-unauthorized-experimental
        authInterrupts: true,

        optimizePackageImports: isProductionBuild ? [
            '@mdxeditor/editor',
            '@mui/x-charts',
            '@mui/x-charts-premium',
            '@mui/x-data-grid',
            '@mui/x-data-grid-premium',
            '@mui/x-date-pickers',
            '@mui/x-scheduler-premium',
            'react-hook-form-mui',
        ] : undefined,

        cpus: 8,
        workerThreads: true,

        turbopackInputSourceMaps: false,
        turbopackMangleExportNames: isProductionBuild ? undefined : false,
        turbopackRemoveUnusedExports: isProductionBuild ? undefined : false,
        turbopackRemoveUnusedImports: isProductionBuild ? undefined : false,

        serverActions: {
            bodySizeLimit: '15mb',
        },

        staleTimes: {
            dynamic: 60,
        },
        turbopackRustReactCompiler: true,
    },
    headers: async () => ([
        {
            source: '/(.*)',
            headers: [
                {
                    key: 'X-Content-Type-Options',
                    value: 'nosniff',
                },
                {
                    key: 'X-Frame-Options',
                    value: 'DENY',
                },
                {
                    key: 'Referrer-Policy',
                    value: 'strict-origin-when-cross-origin',
                },
                {
                    key: 'Cross-Origin-Opener-Policy',
                    value: 'same-origin',
                },
                {
                    key: 'Cross-Origin-Resource-Policy',
                    value: 'same-origin',
                },
                {
                    key: 'Permissions-Policy',
                    value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
                },
                ...(process.env.NODE_ENV === 'production' ? [
                    {
                        key: 'Strict-Transport-Security',
                        value: 'max-age=31536000; includeSubDomains',
                    },
                ] : []),
            ],
        },
        {
            source: '/statusz',
            headers: [
                {
                    key: 'Cross-Origin-Resource-Policy',
                    value: 'cross-origin',
                },
            ],
        },
        {
            source: '/sw.js',
            headers: [
                {
                    key: 'Cache-Control',
                    value: 'no-cache, no-store, must-revalidate',
                },
                {
                    key: 'Content-Type',
                    value: 'application/javascript; charset=utf-8',
                },
            ],
        },
    ]),
    output: isProductionBuild ? 'standalone' : undefined,
    partialPrefetching: false,
    poweredByHeader: false,
    reactCompiler: true,
    reactStrictMode: true,
    redirects: async() => ([
        {
            source: '/hallo',
            destination: '/registration',
            permanent: true,
        },
        {
            source: '/hello',
            destination: '/registration',
            permanent: true,
        },
        {
            source: '/house-rules',
            destination: 'https://animecon.nl/en/information/house-rules',
            permanent: true,
        },
    ]),
    serverExternalPackages: [
        '@google/genai',
        '@simplewebauthn/server',
        'mariadb',
        'nodemailer',
        'rehype-react',
        'rehype-stringify',
        'remark-directive',
        'remark-gfm',
        'remark-parse',
        'remark-rehype',
        'ts-sql-query',
        'twilio',
        'unified',
        'unist-util-visit',
    ],
    turbopack: {
        rules: {
            '*.html': { condition: { query: '?raw' }, type: 'raw' },
        },
        resolveAlias: hasTimelinePackage ? undefined : {
            '@AnimeNL/volunteer-manager-timeline':
                './app/components/proxy/volunteer-manager-timeline.tsx',
            '@AnimeNL/volunteer-manager-timeline/dist/volunteer-manager-timeline.css':
                './app/components/proxy/volunteer-manager-timeline.css',
        },
    },
    typedRoutes: false,
};

module.exports = nextConfig;
