// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { z } from 'zod/v4';

import { instrumentedJsonFetch } from '../Instrumentation';

import * as ytp from './YourTicketProviderTypes';

/**
 * Settings required by the YourTicketProvider integration.
 */
export interface YourTicketProviderClientSettings {
    /**
     * API key that will be the authentication token for the YourTicketProvider Ticketing API
     * integration. This must be the API key by the event's owner; it's not sufficient to have
     * access to the event through another account.
     *
     * @see https://ytpstorage1.blob.core.windows.net/media/YTP%20Ticketing%20API%20Specifications.pdf
     */
    ticketingApiKey: string;

    /**
     * API key that will be the authentication token for the YourTicketProvider Visitor Information
     * API integration. This is a separate system for an unknown reason.
     *
     * @see https://ytpstorage1.blob.core.windows.net/media/VisitorInformationApi.pdf
     */
    visitorApiKey: string;

    /**
     * Endpoint through which the YourTicketProvider API can be reached.
     */
    endpoint: string;
}

/**
 * Base URL for the YourTicketProvider Visitor Information API.
 */
const kVisitorInformationEndpoint = 'https://www.yourticketprovider.nl/api/integration/products';

/**
 * Properties that make up a request to the YourTicketProvider Ticketing API.
 */
interface YourTicketProviderRequest {
    /**
     * Pathname to the API that should be called, e.g. "/event".
     */
    api: string;

    /**
     * Generalised pathname to record in instrumentation logs when `api` contains dynamic IDs.
     */
    operation?: string;

    /**
     * Request method using which the API should be called.
     */
    method: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT';

    /**
     * Request body that should be included with the API call.
     */
    body?: any;
}

/**
 * Properties necessary to issue a request to the Visitor Information API.
 *
 * @see https://ytpstorage1.blob.core.windows.net/media/VisitorInformationApi.pdf
 */
type VisitorInformationRequest =
    {
        /**
         * Type of request to issue to the API.
         */
        type: 'lastUpdated',

        /**
         * Time since which any updated purchases should be retrieved.
         */
        since: Temporal.ZonedDateTime;

        /**
         * Number of records to skip for pagination. (Should default to "0".)
         */
        skip: number;

        /**
         * Number of records to retrieve.
         */
        take: number;

    } |
    {
        /**
         * Type of request to issue to the API.
         */
        type: 'barcode',

        /**
         * Barcode to search for in the system.
         */
        barcode: string;
    };

/**
 * The YourTicketProvider client integrates with the YTP Ticketing API to obtain information about
 * the products and tickets sold for particular events.
 *
 * @see https://ytpstorage1.blob.core.windows.net/media/YTP%20Ticketing%20API%20Specifications.pdf
 * @see https://www.yourticketprovider.nl/account/accountintegrations/ticketing-api
 */
export class YourTicketProviderClient {
    #settings: YourTicketProviderClientSettings;

    constructor(settings: YourTicketProviderClientSettings) {
        this.#settings = settings;
    }

    // ---------------------------------------------------------------------------------------------
    // Public APIs:
    // ---------------------------------------------------------------------------------------------

    /**
     * Lists the events accessible for the current authentication token.
     *
     * @param organiserId ID of the organiser for whom event information should be listed.
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of events that exist in our YourTicketProvider account.
     */
    async listEvents(organiserId: number): Promise<ytp.OrganiserEventResponse> {
        return (await this.issueRequest(ytp.kOrganiserEventResponse, {
            api: `/Organisers(${organiserId})/Events`,
            operation: '/Organisers(<Id>)/Events',
            method: 'GET',
        })).value;
    }

    /**
     * Lists the organisers accessible with the current authentication token.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of events that exist in our YourTicketProvider account.
     */
    async listOrganisers(): Promise<ytp.OrganisersResponse> {
        return (await this.issueRequest(ytp.kOrganisersResponse, {
            api: '/Organisers',
            method: 'GET',
        })).value;
    }

    /**
     * Lists both tickets and products that have been created for the given `eventId`.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of events that exist in our YourTicketProvider account.
     */
    async listTicketsAndProducts(id: number): Promise<ytp.TicketsResponse> {
        return (await this.issueRequest(ytp.kTicketsResponse, {
            api: `/Events(${id})/Tickets`,
            operation: '/Events(<Id>)/Tickets',
            method: 'GET',
        })).value;
    }

    // ---------------------------------------------------------------------------------------------
    // Ticketing API:
    // ---------------------------------------------------------------------------------------------

    /**
     * Posts to have the purchase with the given `purchaseId` updated.
     *
     * @api PUT /Purchases(<Id>)
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Unknown.
     */
    async postUpdatePurchase(purchaseId: number, request: ytp.TicketingPurchaseUpdateRequest)
        : Promise<ytp.TicketingPurchaseUpdateResponse>
    {
        const validatedRequest = ytp.kTicketingPurchaseUpdateRequest.parse(request);
        return this.issueRequest(ytp.kTicketingPurchaseUpdateResponse, {
            api: `/Purchases(${purchaseId})`,
            operation: '/Purchases(<Id>)',
            method: 'PUT',
            body: validatedRequest,
        });
    }

    /**
     * Fetches the purchase with the given `purchaseId`.
     *
     * @api GET /Purchases(<Id>)
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Information about this specific purchase.
     */
    async getPurchase(purchaseId: number): Promise<ytp.TicketingPurchaseResponse> {
        return this.issueRequest(ytp.kTicketingPurchaseResponse, {
            api: `/Purchases(${purchaseId})`,
            operation: '/Purchases(<Id>)',
            method: 'GET',
        });
    }

    /**
     * Fetches the items that were purchased as part of the given `purchaseId`.
     *
     * @api GET /Purchases(<Id>)/PurchaseItems
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Information about the items included in this specific purchase.
     */
    async getPurchasePurchaseItems(purchaseId: number)
        : Promise<ytp.TicketingPurchasePurchaseItemsResponse>
    {
        return (await this.issueRequest(ytp.kTicketingPurchasePurchaseItemsResponse, {
            api: `/Purchases(${purchaseId})/PurchaseItems`,
            operation: '/Purchases(<Id>)/PurchaseItems',
            method: 'GET',
        })).value;
    }

    // ---------------------------------------------------------------------------------------------
    // Visitor Information API:
    // ---------------------------------------------------------------------------------------------

    /**
     * Queries the Visitor Information API for the given `request`.
     *
     * @see https://ytpstorage1.blob.core.windows.net/media/VisitorInformationApi.pdf
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of purchases and tickets that are in scope of the request.
     */
    async queryVisitorInformation(externalEventId: string, request: VisitorInformationRequest)
        : Promise<ytp.VisitorInformationResponse>
    {
        if (!this.#settings.visitorApiKey)
            throw new Error('Unable to query the Visitor Information API without an API key');

        const endpointParams = new URLSearchParams();
        switch (request.type) {
            case 'barcode':
                endpointParams.set('barcode', request.barcode);
                break;

            case 'lastUpdated': {
                const lastUpdatedInstant = request.since.round('seconds').toInstant()

                endpointParams.set('lastUpdatedSince', lastUpdatedInstant.toString());
                endpointParams.set('skip', request.skip.toString());
                endpointParams.set('take', request.take.toString());
                break;
            }
        }

        const operation = `${kVisitorInformationEndpoint}/<Id>/purchases`;
        const endpoint = `${kVisitorInformationEndpoint}/${externalEventId}/purchases?${endpointParams}`;

        const responseJson = await instrumentedJsonFetch(
            { integration: 'YourTicketProvider', operation },
            endpoint,
            {
                method: 'GET',
                headers: [
                    [ 'Accept', 'application/json' ],
                    [ 'Authorization', `Bearer ${this.#settings.visitorApiKey}` ],
                ],
            },
            { schema: ytp.kVisitorInformationResponse });

        // Sort the retrieved entries based on their last updated time in ascending order. The API
        // response seems to consistently do this, but other timing issues convince me that this is
        // a worthy layer of added safety.
        const lastUpdatedCache: Map<string, Temporal.Instant> = new Map();

        responseJson.sort((lhs, rhs) => {
            let lhsLastUpdated = lastUpdatedCache.get(lhs.reference);
            let rhsLastUpdated = lastUpdatedCache.get(rhs.reference);

            if (!lhsLastUpdated) {
                lhsLastUpdated = Temporal.Instant.from(lhs.lastUpdated);
                lastUpdatedCache.set(lhs.reference, lhsLastUpdated);
            }

            if (!rhsLastUpdated) {
                rhsLastUpdated = Temporal.Instant.from(rhs.lastUpdated);
                lastUpdatedCache.set(rhs.reference, rhsLastUpdated);
            }

            return Temporal.Instant.compare(lhsLastUpdated, rhsLastUpdated);
        });

        return responseJson;
    }

    // ---------------------------------------------------------------------------------------------
    // Internal behaviour:
    // ---------------------------------------------------------------------------------------------

    /**
     * Issues the given `request` on the YourTicketProvider endpoint.
     *
     * Requests are made with an API key that does not expire. The response will be validated based
     * on the given `schema`, where failures will be considered fatal and will thus throw an
     * exception. The validated `T` will be returned.
     *
     * @param schema Schema to validate YourTicketProvider' response with.
     * @param request Request to issue to YourTicketProvider' endpoint.
     * @returns Validated response given by the YourTicketProvider server.
     */
    private async issueRequest<T>(schema: z.ZodType<T>, request: YourTicketProviderRequest)
        : Promise<T>
    {
        const endpoint =
            `${this.#settings.endpoint}${request.api}?api_key=${this.#settings.ticketingApiKey}`;

        let body: BodyInit | undefined;
        let headers: HeadersInit = [
            [ 'Accept', 'application/json' ],
            [ 'Authorization', `${this.#settings.ticketingApiKey}` ],
        ];

        if (!!request.body) {
            body = JSON.stringify(request.body);
            headers = [ ...headers, [ 'Content-Type', 'application/json' ] ];
        }

        const operation = `${this.#settings.endpoint}${request.operation ?? request.api}`;

        return instrumentedJsonFetch(
            { integration: 'YourTicketProvider', operation },
            endpoint,
            {
                method: request.method,
                headers,
                body,
            },
            { schema });
    }
}
