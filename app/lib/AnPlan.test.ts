// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import crypto from 'node:crypto';

import { encryptParameters, getAnPlanActivityUrl, getAnPlanAreaUrl, getAnPlanLocationUrl,
    getAnPlanTimeslotUrl } from './AnPlan';

function decryptParametersForTest(encryptedParameters: string): Record<string, string> {
    const encodedCiphertext = atob(encryptedParameters);
    const key = Buffer.from(process.env.APP_ANPLAN_URL_KEY!, 'utf8');
    const iv = Buffer.from(process.env.APP_ANPLAN_URL_IV!, 'utf8');
    const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
    const plaintext = Buffer.concat([
        decipher.update(Buffer.from(encodedCiphertext, 'base64')),
        decipher.final(),
    ]).toString('utf8');

    return Object.fromEntries(new URLSearchParams(plaintext).entries());
}

describe('AnPlan', () => {
    beforeEach(() => {
        vi.stubEnv('APP_ANPLAN_URL_KEY', 'g77TDgLy4x7WzVJz');  // random.org-generated value
        vi.stubEnv('APP_ANPLAN_URL_IV', 'Ac5RSe4nmCscKTDz');   // random.org-generated value
    });

    it('is able to compose links to activities, locations and timeslots', () => {
        expect(getAnPlanActivityUrl(/* activityId= */ 42640)).toEqual(
            'https://anplan.animecon.nl/events?bkY4U1RPNklnV0kraUpiWnZqS2NtY2hnNmFjNGd5cURKcFE3R3hNTUZYYz0=');
        expect(getAnPlanAreaUrl(/* areaId= */ 379)).toEqual(
            'https://anplan.animecon.nl/floors?WFozK1NVYzNHcmdkZVl0eVN1Z2Z0aEpDSitNWklZbTlESjByWHBUdzVRQT0=');
        expect(getAnPlanLocationUrl(/* locationId= */ 5360)).toEqual(
            'https://anplan.animecon.nl/locations?a3Y4OHlvS0djZ2dlOVVDY1pieFR4RkhURFVzNVhZSk9pelRWRmRqUXpLRT0=');
        expect(getAnPlanTimeslotUrl(/* timeslotId= */ 103975)).toEqual(
            'https://anplan.animecon.nl/timeslots?L0kxdlE0ZG1tQVY4MEk1NUZkYmdxYVpOODdUbDA3YkFEZlN5eXR1UlZSUT0=');
    });

    it('is able to encrypt, decrypt and roundtrip parameters', () => {
        expect(decryptParametersForTest(
            'bkY4U1RPNklnV0kraUpiWnZqS2NtY2hnNmFjNGd5cURKcFE3R3hNTUZYYz0='))
            .toEqual({ action: 'show', id: '42640' });

        expect(encryptParameters({ action: 'show', id: 5360 })).toEqual(
            'a3Y4OHlvS0djZ2dlOVVDY1pieFR4RkhURFVzNVhZSk9pelRWRmRqUXpLRT0=');

        const inputObject = {
            value: 12345,
            filter: true,
            name: 'example',
        };

        const roundtripObject = decryptParametersForTest(encryptParameters(inputObject));
        expect(roundtripObject).toEqual({
            value: '12345',
            filter: 'true',
            name: 'example',
        });
    });
});
