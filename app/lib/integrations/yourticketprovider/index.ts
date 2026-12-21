// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { YourTicketProviderClient, type YourTicketProviderClientSettings } from './YourTicketProviderClient';
import { readSecrets } from '@lib/Secrets';
import { readSetting } from '@lib/Settings';

export type { YourTicketProviderClient };

/**
 * Gets an instance of the YourTicketProvider client with either the `settings` when given, or
 * default configuration loaded from the database when omitted.
 */
export async function createYourTicketProviderClient(settings?: YourTicketProviderClientSettings)
    : Promise<YourTicketProviderClient>
{
    if (!settings) {
        const [ endpoint, secrets ] = await Promise.all([
            readSetting('integration-ytp-endpoint'),
            readSecrets([
                'integration-ytp-ticketing-api-key',
                'integration-ytp-visitor-api-key',
            ]),
        ]);

        const configuration = {
            'integration-ytp-endpoint': endpoint,
            ...secrets,
        };

        for (const [ key, value ] of Object.entries(configuration)) {
            if (value !== undefined)
                continue;

            throw new Error(`Unable to instantiate the YTP client, missing setting ${key}`);
        }

        settings = {
            ticketingApiKey: configuration['integration-ytp-ticketing-api-key']!,
            visitorApiKey: configuration['integration-ytp-visitor-api-key']!,
            endpoint: configuration['integration-ytp-endpoint']!,
        };
    }

    return new YourTicketProviderClient(settings);
}
