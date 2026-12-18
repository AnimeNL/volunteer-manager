// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';

import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import InitColorSchemeScript from '@mui/material/InitColorSchemeScript';

import { CspNonceProvider } from './components/CspNonceProvider';
import { WebVitalsReporter } from './components/WebVitalsReporter';
import { readSetting } from '@lib/Settings';

import { kCspNonceHeader } from '@lib/ContentSecurityPolicy';

/**
 * The root layout depends on the request's Host header to resolve the active environment, so all
 * routes inheriting from it must be rendered dynamically on demand.
 */
export const dynamic = 'force-dynamic';

/**
 * Default metadata for the application. Any server-side page can override these values, and they
 * will be swapped out in the <head> section of the <RootLayout /> component.
 */
export const metadata: Metadata = {
    appleWebApp: {
        capable: true,
        statusBarStyle: 'default',
        title: 'AnimeCon',
    },
    description: 'Volunteer portal for the AnimeCon conventions',
    icons: [
        {
            rel: 'icon',
            url: '/favicon.ico',
        }
    ],
    robots: 'noindex, nofollow',
    manifest: '/manifest.webmanifest',
    title: 'AnimeCon Volunteering Teams',
};

/**
 * Default viewport configuration for the application.
 */
export const viewport: Viewport = {
    // TODO: Dynamically generate the theme colour based on the environment
    colorScheme: 'only light',
    initialScale: 1,
    viewportFit: 'cover',
    width: 'device-width',
};

/**
 * The root layout of the Volunteer Manager application. Content will be rendered in here based on
 * the path that has been requested by the client, allowing for middleware routing.
 */
export default async function RootLayout(props: LayoutProps<'/'>) {
    const [ requestHeaders, webVitalsReporting ] = await Promise.all([
        headers(),
        readSetting('web-vitals-reporting'),
    ]);

    const nonce = requestHeaders.get(kCspNonceHeader) ?? undefined;

    return (
        <html lang="en" suppressHydrationWarning>
            <head />
            <body>
                <InitColorSchemeScript attribute="class" nonce={nonce} />
                <CspNonceProvider nonce={nonce} />
                <AppRouterCacheProvider options={{ nonce }}>
                    {props.children}
                </AppRouterCacheProvider>
                { !!webVitalsReporting && <WebVitalsReporter /> }
                { process.env.APP_ANALYTICS === '1' &&
                    <script src="https://analytics.beverloo.com/api/script.js"
                            data-site-id="47ebe80cb1b2" nonce={nonce} defer /> }
            </body>
        </html>
    );
}
