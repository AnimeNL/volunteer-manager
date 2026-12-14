// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { MetadataRoute } from 'next';
import { notFound } from 'next/navigation';

import { Cache } from '@lib/cache';
import { computeM3ColorScheme } from './schedule/[event]/lib/m3ColorScheme';
import { determineEnvironment } from '@lib/Environment';
import { getAuthenticationContext } from '@lib/auth';
import { readSetting } from '@lib/Settings';
import db, { tEvents } from '@lib/database';

import { kAnyEvent, kAnyTeam } from '@lib/auth/access';
import { kDefaultThemeColor } from './schedule/[event]/Constants';

/**
 * Generates the Web App Manifest file for the Volunteer Manager. We'll consider both the site's
 * environment and the upcoming event in determining what to generate.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
    const authenticationContext = await getAuthenticationContext();

    const environment = await determineEnvironment();
    if (!environment)
        notFound();

    const event = await Cache.getInstance('ManifestLatestEvent').getOrInsert(async () => {
        return db.selectFrom(tEvents)
            .where(tEvents.eventHidden.equals(/* false= */ 0))
            .select({
                name: tEvents.eventShortName,
                fullName: tEvents.eventName,
            })
            .orderBy(tEvents.eventEndTime, 'desc')
            .limit(1)
            .executeSelectNoneOrOne();
    });

    const configuredThemeColor = await readSetting('theme-color') ?? kDefaultThemeColor;
    const scheme = computeM3ColorScheme(
        /^#[0-9a-fA-F]{6}$/.test(configuredThemeColor) ? configuredThemeColor : kDefaultThemeColor);

    const administrationShortcut: MetadataRoute.Manifest['shortcuts'] = [];
    if (authenticationContext.access.can('event.visible', { event: kAnyEvent, team: kAnyTeam })) {
        administrationShortcut.push({
            name: 'Administration',
            url: '/admin',
            icons: [
                {
                    src: '/images/icon-admin.png',
                    sizes: '192x192',
                    type: 'image/png',
                }
            ],
        });
    }

    const deploymentEnvironment = process.env.APP_DEPLOYMENT_ENVIRONMENT;

    let appName = 'AnimeCon';
    let iconSuffix = '';

    switch (deploymentEnvironment) {
        case 'staging':
            appName = 'AnimeCon Beta';
            iconSuffix = '-beta';
            break;

        case 'dev':
        case 'development':
            appName = 'AnimeCon Dev';
            break;
    }

    const iconPath = (size: number, maskable = false) => {
        const prefix = maskable ? 'launchericon-maskable' : 'launchericon';
        return `/images/${environment.domain}/${prefix}${iconSuffix}-${size}.png`;
    };

    return {
        id: '/',
        name: appName,
        short_name: appName,
        description: `Volunteer Portal for ${event?.fullName || 'AnimeCon events'}`,
        start_url: '/?app',
        scope: '/',
        display: 'standalone',
        launch_handler: {
            client_mode: [ 'focus-existing', 'auto' ],
        },
        background_color: scheme.dark.shell,
        theme_color: scheme.dark.sheet,
        icons: [
            {
                src: iconPath(512),
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: iconPath(256),
                sizes: '256x256',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: iconPath(192),
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: iconPath(144),
                sizes: '144x144',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: iconPath(96),
                sizes: '96x96',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: iconPath(512, /* maskable= */ true),
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
            },
            {
                src: iconPath(192, /* maskable= */ true),
                sizes: '192x192',
                type: 'image/png',
                purpose: 'maskable',
            },
        ],
        screenshots: [
            {
                src: '/images/screenshot-1.png',
                sizes: '586x1041',
                type: 'image/png',
                form_factor: 'narrow',
            },
            {
                src: '/images/screenshot-2.png',
                sizes: '586x1041',
                type: 'image/png',
                form_factor: 'narrow',
            },
            {
                src: '/images/screenshot-3.png',
                sizes: '586x1041',
                type: 'image/png',
                form_factor: 'narrow',
            },
        ],
        shortcuts: [
            ...administrationShortcut,
            {
                name: 'Registration',
                url: '/hello',
                icons: [
                    {
                        src: '/images/icon-registration.png',
                        sizes: '192x192',
                        type: 'image/png',
                    }
                ],
            }
        ],
    }
}
