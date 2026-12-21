// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { TwilioClient, type TwilioSettings } from './TwilioClient';
import { readSecret } from '@lib/Secrets';
import { readSettings } from '@lib/Settings';

export { kTwilioRegion } from './TwilioTypes';

/**
 * Gets an instance of the Twilio client with either the `settings` when given, or default
 * configuration loaded from the database when omitted.
 */
export async function createTwilioClient(settings?: TwilioSettings): Promise<TwilioClient> {
    if (!settings) {
        const [ storedSettings, accountAuthToken ] = await Promise.all([
            readSettings([
                'integration-twilio-account-sid',
                'integration-twilio-messaging-sid-sms',
                'integration-twilio-messaging-sid-whatsapp',
                'integration-twilio-region',
            ]),
            readSecret('integration-twilio-account-auth-token'),
        ]);

        const configuration = {
            ...storedSettings,
            'integration-twilio-account-auth-token': accountAuthToken,
        };

        for (const [ key, value ] of Object.entries(configuration)) {
            if (key === 'integration-twilio-region')
                continue;  // optional

            if (value !== undefined)
                continue;

            throw new Error(`Unable to instantiate the Twilio client, missing setting ${key}`);
        }

        settings = {
            accountSid: configuration['integration-twilio-account-sid']!,
            accountAuthToken: configuration['integration-twilio-account-auth-token']!,
            messagingSidSms: configuration['integration-twilio-messaging-sid-sms']!,
            messagingSidWhatsapp: configuration['integration-twilio-messaging-sid-whatsapp']!,
            region: configuration['integration-twilio-region'],
        };
    }

    return new TwilioClient(settings);
}
