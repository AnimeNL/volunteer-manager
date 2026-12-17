// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AnimeConClient, type AnimeConClientSettings } from './AnimeConClient';
import { Instrumentation } from '../Instrumentation';

describe('Client', () => {
    let fetches: { input: string, init: RequestInit }[] = [];
    let responses: { status: number, payload: any }[] = [];

    beforeEach(() => {
        fetches = [];
        responses = [];

        vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    async function mockFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
        expect(responses.length).toBeGreaterThan(0);
        expect(typeof input).toEqual('string');  // assumption

        fetches.push({
            input: input as string,
            init: init!
        });

        const response = responses.shift()!;
        return new Response(JSON.stringify(response.payload), {
            status: response.status,
        });
    }

    const kMockClientSettings: AnimeConClientSettings = {
        apiEndpoint: 'https://example.com/api',
        authEndpoint: 'https://example.com/auth',
        clientId: 'MY_ID',
        clientSecret: 'MY_SECRET',
        username: 'MY_USERNAME',
        password: 'MY_PASSWORD',
        scopes: 'MY_SCOPE'
    };

    const kMockAuthenticationResponse: typeof responses[number] = {
        status: 200,
        payload: {
            token_type: 'Bearer',
            access_token: '$ACCESS_TOKEN$',
            refresh_token: '$REFRESH_TOKEN$',
            expires_in: 3600
        },
    };

    it('will obtain an authentication token prior to making the api call', async () => {
        responses.push(kMockAuthenticationResponse);
        responses.push({ status: 200, payload: [ /* empty floors */ ] });

        const client = new AnimeConClient(kMockClientSettings);
        const response = await client.getFloors();

        expect(response).toEqual([]);

        expect(fetches.length).toEqual(2);
        const [ authFetch, apiFetch ] = fetches;

        expect(authFetch.input).toEqual(kMockClientSettings.authEndpoint);
        expect(authFetch.init.body).not.toBeUndefined();
        expect(authFetch.init.body + '').toEqual('[object FormData]');

        expect(apiFetch.input).toEqual(`${kMockClientSettings.apiEndpoint}/floors.json?`);
        expect(apiFetch.init.body).toBeUndefined();

        const headers = apiFetch.init.headers;

        expect(headers).not.toBeUndefined();
        expect(headers).toHaveLength(1);

        const [ headerName, headerValue ] = (headers as [ string, string ][])[0];

        expect(headerName).toEqual('Authorization');
        expect(headerValue).toEqual('Bearer $ACCESS_TOKEN$');
    });

    it('is able to compose api call endpoints depending on the filters', async () => {
        responses.push(kMockAuthenticationResponse);
        responses.push({ status: 200, payload: [ /* empty timeslots */ ] });

        const client = new AnimeConClient(kMockClientSettings);
        const withContextSpy = vi.spyOn(Instrumentation, 'withContext');
        const response = await client.getTimeslots({
            'dateStartsAt[after]': '2023-06-01',
            'dateEndsAt[before]': '2023-06-30',
        });

        expect(response).toEqual([]);

        expect(fetches.length).toEqual(2);
        expect(fetches[1].input).toEqual(
            `${kMockClientSettings.apiEndpoint}/timeslots.json?dateStartsAt%5Bafter%5D=2023-06-01` +
            '&dateEndsAt%5Bbefore%5D=2023-06-30');
        expect(withContextSpy).toHaveBeenLastCalledWith({
            integration: 'AnimeCon',
            operation: `${kMockClientSettings.apiEndpoint}/timeslots.json`,
        });
    });
});
