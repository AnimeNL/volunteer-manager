// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { WeeztixClient } from './WeeztixClient';
import { assertRequiredSettings } from '../Instrumentation';
import { readSecrets } from '@lib/Secrets';
import { readSettings } from '@lib/Settings';

export type { Order } from './WeeztixTypes';
export type { WeeztixClient };

/**
 * Settings that may be omitted when `optionalMetadataFields` is enabled in `createWeeztixClient()`.
 */
const kOptionalMetadataSettings = [
    'integration-weeztix-company-id',
    'integration-weeztix-meta-first-name-id',
    'integration-weeztix-meta-function-id',
    'integration-weeztix-meta-last-name-id',
    'integration-weeztix-meta-nickname-id',
    'integration-weeztix-meta-organisation-id',
] as const;

/**
 * Gets an instance of the Weeztix client configured from the database. When
 * `optionalMetadataFields` is `true`, the company and metadata ID settings may be omitted.
 */
export async function createWeeztixClient(optionalMetadataFields?: boolean)
    : Promise<WeeztixClient>
{
    const [ storedSettings, secrets ] = await Promise.all([
        readSettings([
            'integration-weeztix-access-token-expiration',
            'integration-weeztix-client-id',
            'integration-weeztix-company-id',
            'integration-weeztix-meta-first-name-id',
            'integration-weeztix-meta-function-id',
            'integration-weeztix-meta-last-name-id',
            'integration-weeztix-meta-nickname-id',
            'integration-weeztix-meta-organisation-id',
            'integration-weeztix-refresh-token-expiration',
        ]),
        readSecrets([
            'integration-weeztix-access-token',
            'integration-weeztix-client-secret',
            'integration-weeztix-refresh-token',
        ]),
    ]);

    const configuration = { ...storedSettings, ...secrets };
    assertRequiredSettings(
        'Weeztix',
        configuration,
        optionalMetadataFields ? kOptionalMetadataSettings : undefined);

    return new WeeztixClient({
        accessToken: {
            token: configuration['integration-weeztix-access-token']!,
            expiration: Temporal.Instant.fromEpochMilliseconds(
                configuration['integration-weeztix-access-token-expiration']!),
        },
        refreshToken: {
            token: configuration['integration-weeztix-refresh-token']!,
            expiration: Temporal.Instant.fromEpochMilliseconds(
                configuration['integration-weeztix-refresh-token-expiration']!),
        },
        clientId: configuration['integration-weeztix-client-id']!,
        clientSecret: configuration['integration-weeztix-client-secret']!,
        companyId: configuration['integration-weeztix-company-id']!,
        meta: {
            firstName: configuration['integration-weeztix-meta-first-name-id']!,
            function: configuration['integration-weeztix-meta-function-id']!,
            lastName: configuration['integration-weeztix-meta-last-name-id']!,
            nickname: configuration['integration-weeztix-meta-nickname-id']!,
            organisation: configuration['integration-weeztix-meta-organisation-id']!,
        },
    });
}

/**
 * Computes the total capacity of a Weeztix ticket or product type from its `available` stock,
 * `sold` count, and `status`. In Weeztix, an `available` stock of `0` represents unlimited capacity
 * unless the ticket's `status` is `'sold_out'`.
 */
export function computeWeeztixTicketCapacity(
    available: number, sold: number, status: string): number | undefined
{
    if (available > 0)
        return available + sold;

    if (status === 'sold_out' && sold > 0)
        return sold;

    return undefined;
}
