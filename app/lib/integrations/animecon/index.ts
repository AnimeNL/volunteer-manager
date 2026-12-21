// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { AnimeConClient, type AnimeConClientSettings } from './AnimeConClient';
import { readSecrets } from '@lib/Secrets';
import { readSettings } from '@lib/Settings';

/**
 * Re-export the primary types that consumers of this integration would interact with.
 */
export type { Activity, ActivityType, Floor, FloorApi, Location, Timeslot } from './AnimeConTypes';
export { AnimeConClient };

/**
 * Gets an instance of the AnimeCon client with either the `settings` when given, or default
 * configuration loaded from the database when omitted.
 */
export async function createAnimeConClient(settings?: Partial<AnimeConClientSettings>)
    : Promise<AnimeConClient>
{
    const [ storedSettings, secrets ] = await Promise.all([
        readSettings([
            'integration-animecon-api-endpoint',
            'integration-animecon-auth-endpoint',
            'integration-animecon-client-id',
            'integration-animecon-username',
            'integration-animecon-scopes',
        ]),
        readSecrets([
            'integration-animecon-client-secret',
            'integration-animecon-password',
        ]),
    ]);

    const configuration = { ...storedSettings, ...secrets };
    for (const [ key, value ] of Object.entries(configuration)) {
        if (value !== undefined)
            continue;

        throw new Error(`Unable to instantiate the AnimeCon client, missing setting ${key}`);
    }

    const defaultSettings = {
        apiEndpoint: configuration['integration-animecon-api-endpoint']!,
        authEndpoint: configuration['integration-animecon-auth-endpoint']!,
        clientId: configuration['integration-animecon-client-id']!,
        clientSecret: configuration['integration-animecon-client-secret']!,
        username: configuration['integration-animecon-username']!,
        password: configuration['integration-animecon-password']!,
        scopes: configuration['integration-animecon-scopes']!,
    };

    return new AnimeConClient({
        ...defaultSettings,
        ...settings,
    });
}
