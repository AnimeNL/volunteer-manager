// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { z } from 'zod/v4';

import { Instrumentation } from '../Instrumentation';
import { writeSecrets } from '@lib/Secrets';
import { writeSettings } from '@lib/Settings';

import * as weeztix from './WeeztixTypes';

/**
 * Settings required by the Weeztix integration.
 */
export interface WeeztixClientSettings {
    /**
     * Ephemeral access token through which requests can be authorized.
     */
    accessToken: {
        /**
         * Bearer token to include in the request.
         */
        token: string;

        /**
         * Time at which the token will expire.
         */
        expiration: Temporal.Instant;
    };

    /**
     * Longer term access token through which access tokens can be refreshed.
     */
    refreshToken: {
        /**
         * Bearer token to include in the request.
         */
        token: string;

        /**
         * Time at which the token will expire.
         */
        expiration: Temporal.Instant;
    };

    /**
     * Unique ID assigned to our client.
     */
    clientId: string;

    /**
     * Secret used to authenticate our client.
     */
    clientSecret: string;

    /**
     * Company that the Weeztix integration has been associated with.
     */
    companyId: string;

    /**
     * GUIDs given to the metadata fields we use.
     */
    meta: {
        /**
         * First name field.
         */
        firstName: string;

        /**
         * Role field ("Staff", "Senior Crew", ...).
         */
        function: string;

        /**
         * Last name field.
         */
        lastName: string;

        /**
         * Nickname field, to be used instead of a person's real name.
         */
        nickname: string;

        /**
         * Organisation field ("HR & Security", "Events", "Tech", ...).
         */
        organisation: string;
    }
}

/**
 * Properties set for a
 */
interface WeeztixRequest {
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
    method: 'DELETE' | 'GET' | 'POST' | 'PUT';

    /**
     * Request body that should be included with the API call.
     */
    body?: unknown;

    /**
     * Whether this request is a retry following a (necessary) refresh of the access token.
     */
    retry?: boolean;
}

/**
 * Endpoint that hosts the API. Apparently this *will* change.
 *
 * @see https://docs.weeztix.com/api/dashboard/dashboard
 */
const kWeeztixApiEndpoint = 'https://api.weeztix.com';

/**
 * Endpoint through which access tokens can be obtained.
 *
 * @see https://docs.weeztix.com/docs/introduction/authentication/refresh-token
 */
const kWeeztixTokenRefreshEndpoint = 'https://auth.weeztix.com/tokens';

/**
 * Newly obtained OAuth tokens returned by a single in-flight token refresh.
 */
interface RefreshedWeeztixTokens {
    accessToken: WeeztixClientSettings['accessToken'];
    refreshToken: WeeztixClientSettings['refreshToken'];
}

/**
 * Process-wide in-flight token refresh promise shared across `WeeztixClient` instances so
 * concurrent requests do not race on Weeztix's rotating refresh tokens.
 */
let kPendingTokenRefresh: Promise<RefreshedWeeztixTokens> | undefined;

/**
 * Client through which we communicate with the Weeztix API, utilising their REST endpoints.
 *
 * @see https://docs.weeztix.com/api/dashboard/dashboard
 * @see https://docs.weeztix.com/docs/
 */
export class WeeztixClient {
    #settings: WeeztixClientSettings;

    constructor(settings: WeeztixClientSettings) {
        this.#settings = settings;
    }

    // ---------------------------------------------------------------------------------------------
    // Getters:
    // ---------------------------------------------------------------------------------------------

    /**
     * GUID assigned to our company by Weeztix.
     */
    get companyId() { return this.#settings.companyId; }

    /**
     * GUID of the first_name field.
     */
    get metaFirstNameId() { return this.#settings.meta.firstName; }

    /**
     * GUID of the Role field ("Staff", "Senior Crew", ...).
     */
    get metaFunctionId() { return this.#settings.meta.function; }

    /**
     * GUID of the last_name field.
     */
    get metaLastNameId() { return this.#settings.meta.lastName; }

    /**
     * GUID of the Nickname field, to be used instead of a person's real name.
     */
    get metaNicknameId() { return this.#settings.meta.nickname; }

    /**
     * GUID of the Organisation field ("HR & Security", "Events", "Tech", ...).
     */
    get metaOrganisationId() { return this.#settings.meta.organisation; }

    // ---------------------------------------------------------------------------------------------
    // Public APIs:
    // ---------------------------------------------------------------------------------------------

    /**
     * Cancels and optionally refunds an order, or specific items within it, identified by
     * `orderGuid`.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Cancellation and refund result returned by Weeztix.
     */
    async cancelOrder(orderGuid: string, request: weeztix.DeleteOrderCustomRefundRequest)
        : Promise<weeztix.DeleteOrderCustomRefundResponse>
    {
        const validatedRequest = weeztix.kDeleteOrderCustomRefundRequest.parse(request);
        return this.issueRequest(weeztix.kDeleteOrderCustomRefundResponse, {
            api: `/order/${orderGuid}/custom_refund`,
            operation: '/order/<Id>/custom_refund',
            method: 'DELETE',
            body: validatedRequest,
        });
    }

    /**
     * Creates a new metadata entry for the ticket identified by `ticketGuid` within `orderGuid`.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Created ticket metadata entry.
     */
    async createOrderTicketMetadata(
        orderGuid: string, ticketGuid: string, request: weeztix.PostOrderTicketMetadataRequest)
            : Promise<weeztix.OrderTicketMetadataResponse>
    {
        const validatedRequest = weeztix.kPostOrderTicketMetadataRequest.parse(request);
        return this.issueRequest(weeztix.kOrderTicketMetadataResponse, {
            api: `/order/${orderGuid}/tickets/${ticketGuid}/metadata`,
            operation: '/order/<Id>/tickets/<Id>/metadata',
            method: 'POST',
            body: validatedRequest,
        });
    }

    /**
     * Creates a new guestlist order for `eventGuid` based on the given `request`.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Creation result returned by Weeztix, including the new `order_id`.
     */
    async createTicket(eventGuid: string, request: weeztix.PostEventGuestlistRequest)
        : Promise<weeztix.PostEventGuestlistResponse>
    {
        const validatedRequest = weeztix.kPostEventGuestlistRequest.parse(request);
        return this.issueRequest(weeztix.kPostEventGuestlistResponse, {
            api: `/event/${eventGuid}/guestlist`,
            operation: '/event/<Id>/guestlist',
            method: 'POST',
            body: validatedRequest,
        });
    }

    /**
     * Retrieves details for the specific event identified by `eventGuid`, including the owning
     * company's GUID required by company-scoped statistics endpoints.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Details about the requested event.
     */
    async getEvent(eventGuid: string): Promise<weeztix.GetEventResponse> {
        return this.issueRequest(weeztix.kGetEventResponse, {
            api: `/event/${eventGuid}`,
            operation: '/event/<Id>',
            method: 'GET',
        });
    }

    /**
     * Retrieves the full order details (including tickets, products, payments and refunds) for the
     * order identified by `orderGuid`.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Details about the requested order.
     */
    async getOrder(orderGuid: string): Promise<weeztix.GetOrderResponse> {
        return this.issueRequest(weeztix.kGetOrderResponse, {
            api: `/order/${orderGuid}`,
            operation: '/order/<Id>',
            method: 'GET',
        });
    }

    /**
     * Lists events that are accessible with the authentication token, past and future. Soft deleted
     * events will be omitted from the listing.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of events that exist in our Weeztix account.
     */
    async listEvents(): Promise<weeztix.GetEventsResponse> {
        return this.issueRequest(weeztix.kGetEventsResponse, {
            api: '/event/normal',
            method: 'GET',
        });
    }

    /**
     * Lists the metadata that exists for our company. Soft deleted fields will be omitted.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of events that exist in our Weeztix account.
     */
    async listMetadata(): Promise<weeztix.GetMetadataResponse> {
        return this.issueRequest(weeztix.kGetMetadataResponse, {
            api: '/metaData/normal',
            method: 'GET',
        });
    }

    /**
     * Lists the scan actions recorded for the order identified by `orderGuid`.
     *
     * @see https://docs.weeztix.com/api/dashboard/get-order-scan-actions
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of scan actions recorded for the requested order.
     */
    async listOrderScanActions(orderGuid: string): Promise<weeztix.GetOrderScanActionsResponse> {
        return this.issueRequest(weeztix.kGetOrderScanActionsResponse, {
            api: `/order/${orderGuid}/scanactions`,
            operation: '/order/<Id>/scanactions',
            method: 'GET',
        });
    }

    /**
     * Queries orders using the Weeztix Elasticsearch statistics API.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Normalised list of matching order summaries sorted chronologically when possible.
     */
    async listOrders(request: weeztix.PostStatisticsOrdersRequest)
        : Promise<weeztix.Order[]>
    {
        const validatedRequest = weeztix.kPostStatisticsOrdersRequest.parse(request);
        const response = await this.issueRequest(weeztix.kPostStatisticsOrdersResponse, {
            api: `/statistics/orders/${this.#settings.companyId}`,
            operation: '/statistics/orders/<Id>',
            method: 'POST',
            body: validatedRequest,
        });

        return response.hits.hits.map(hit => hit._source);
    }

    /**
     * Lists the scanner types accessible to the authenticated user.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of scanners that exist in our Weeztix account, across event.
     */
    async listScannerTypes(): Promise<weeztix.GetScannerTypesResponse> {
        return this.issueRequest(weeztix.kGetScannerTypesResponse, {
            api: `/scanner/normal`,
            method: 'GET',
        });
    }

    /**
     * Lists the ticket types that have been attached to the given `shopId`.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of ticket types that have been attached to the given `shopId`.
     */
    async listShopTicketTypes(shopId: string): Promise<weeztix.GetShopTicketTypesResponse> {
        return this.issueRequest(weeztix.kGetShopTicketTypesResponse, {
            api: `/shop/${shopId}/tickets`,
            operation: '/shop/<Id>/tickets',
            method: 'GET',
        });
    }

    /**
     * Lists the shops that exist as part of our Weeztix company.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of shops that exist in our Weeztix account, across event.
     */
    async listShops(): Promise<weeztix.GetShopsResponse> {
        return this.issueRequest(weeztix.kGetShopsResponse, {
            api: `/shop/normal`,
            method: 'GET',
        });
    }

    /**
     * Lists the ticket types that have been associated with the given `eventId`.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Array of tickets that exist in our Weeztix account for this event.
     */
    async listTicketTypes(eventId: string): Promise<weeztix.GetTicketTypesResponse> {
        return this.issueRequest(weeztix.kGetTicketTypesResponse, {
            api: `/event/${eventId}/ticket/products`,
            operation: '/event/<Id>/ticket/products',
            method: 'GET',
        });
    }

    /**
     * Resend the confirmation e-mail for the given `orderId`.
     */
    async resendConfirmationEmail(orderId: string): Promise<boolean> {
        return this.issueRequest(/* no response schema= */ undefined, {
            api: `/order/${orderId}/resend`,
            operation: '/order/<Id>/resend',
            method: 'GET',
        });
    }

    /**
     * Scans `barcode` in using the scanner type identified by `scannerTypeGuid`. `barcode` is
     * URL-encoded because it may originate from arbitrary scanned QR input containing reserved
     * URL characters (such as `/`, `?`, or `#`).
     *
     * @see https://docs.weeztix.com/api/dashboard/scan-in-barcode-on-scanner-type-order
     * @throws An exception when the network request fails or Weeztix rejects the scan.
     * @returns `true` when the barcode was scanned in successfully.
     */
    async scanBarcodeIn(barcode: string, scannerTypeGuid: string): Promise<boolean> {
        return this.scanBarcode(barcode, scannerTypeGuid, 'POST');
    }

    /**
     * Scans `barcode` out using the scanner type identified by `scannerTypeGuid`. `barcode` is
     * URL-encoded because it may originate from arbitrary scanned QR input containing reserved
     * URL characters (such as `/`, `?`, or `#`).
     *
     * @see https://docs.weeztix.com/api/dashboard/scan-out-barcode-on-scanner-type-order
     * @throws An exception when the network request fails or Weeztix rejects the scan.
     * @returns `true` when the barcode was scanned out successfully.
     */
    async scanBarcodeOut(barcode: string, scannerTypeGuid: string): Promise<boolean> {
        return this.scanBarcode(barcode, scannerTypeGuid, 'DELETE');
    }

    /**
     * Updates the receiver information (e.g. e-mail address, name, or locale) for the order
     * identified by `orderGuid`.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Updated details about the order.
     */
    async updateOrderReceiver(orderGuid: string, request: weeztix.PutOrderReceiverRequest)
        : Promise<weeztix.PutOrderReceiverResponse>
    {
        const validatedRequest = weeztix.kPutOrderReceiverRequest.parse(request);
        return this.issueRequest(weeztix.kPutOrderReceiverResponse, {
            api: `/order/${orderGuid}`,
            operation: '/order/<Id>',
            method: 'PUT',
            body: validatedRequest,
        });
    }

    /**
     * Updates an existing metadata entry identified by `orderMetadataGuid` for `ticketGuid` within
     * `orderGuid`.
     *
     * @throws An exception when the network request fails, or the response cannot be validated.
     * @returns Updated ticket metadata entry.
     */
    async updateOrderTicketMetadata(
        orderGuid: string, ticketGuid: string, orderMetadataGuid: string,
        request: weeztix.PutOrderTicketMetadataRequest)
            : Promise<weeztix.OrderTicketMetadataResponse>
    {
        const validatedRequest = weeztix.kPutOrderTicketMetadataRequest.parse(request);
        return this.issueRequest(weeztix.kOrderTicketMetadataResponse, {
            api: `/order/${orderGuid}/tickets/${ticketGuid}/metadata/${orderMetadataGuid}`,
            operation: '/order/<Id>/tickets/<Id>/metadata/<Id>',
            method: 'PUT',
            body: validatedRequest,
        });
    }

    // ---------------------------------------------------------------------------------------------
    // Internal behaviour:
    // ---------------------------------------------------------------------------------------------

    /**
     * Issues a barcode scan-in (`POST`) or scan-out (`DELETE`) request to Weeztix.
     */
    private async scanBarcode(
        barcode: string, scannerTypeGuid: string, method: 'DELETE' | 'POST'): Promise<boolean>
    {
        const encodedBarcode = encodeURIComponent(barcode);
        return this.issueRequest(/* no response schema= */ undefined, {
            api: `/order/scanbarcode/${encodedBarcode}/scannertype/${scannerTypeGuid}`,
            operation: '/order/scanbarcode/<Id>/scannertype/<Id>',
            method,
        });
    }

    /**
     * Issues the given `request` on the Weeztix endpoint.
     *
     * Requests are made with the access token. When this has expired, a single OAuth request will
     * be attempted to obtain a new access token using the refresh token, which will be persisted in
     * settings when successful.
     *
     * When `schema` is provided, the response will be validated based on it, where failures will be
     * considered fatal and will thus throw an exception. When `schema` is `undefined`, the
     * response body is ignored and `true` is returned upon an OK HTTP status code.
     *
     * @param schema Schema to validate Weeztix' response with, or `undefined` to ignore the body.
     * @param request Request to issue to Weeztix' endpoint.
     * @returns Validated response given by the Weeztix server, or `true` when `schema` is omitted.
     */
    private async issueRequest(schema: undefined, request: WeeztixRequest): Promise<boolean>;
    private async issueRequest<T>(schema: z.ZodType<T>, request: WeeztixRequest): Promise<T>;
    private async issueRequest<T>(schema: z.ZodType<T> | undefined, request: WeeztixRequest)
        : Promise<T | boolean>;
    private async issueRequest<T>(schema: z.ZodType<T> | undefined, request: WeeztixRequest)
        : Promise<T | boolean>
    {
        const currentInstant = Temporal.Now.instant();
        const expirationInstant = currentInstant.add({ minutes: 5 });

        // Automatically refresh the access token when it either as expired, or is due to expire in
        // the near future. We do this to avoid unnecessary roundtrips on 401 responses.
        if (Temporal.Instant.compare(expirationInstant, this.#settings.accessToken.expiration) >= 0)
            return this.refreshToken(schema, request);

        const endpoint = `${kWeeztixApiEndpoint}${request.api}`;
        const operation = `${kWeeztixApiEndpoint}${request.operation ?? request.api}`;
        const instrumentation = Instrumentation.withContext({
            integration: 'Weeztix',
            operation,
        });

        const headers: Record<string, string> = {
            Authorization: `Bearer ${this.#settings.accessToken.token}`,
        };

        let body: string | undefined;
        if (request.body !== undefined) {
            body = JSON.stringify(request.body);
            headers['Content-Type'] = 'application/json';
        }

        const response = await instrumentation.instrumentedFetch(endpoint, {
            method: request.method,
            headers,
            ...(body !== undefined ? { body } : {}),
        });

        // HTTP status codes that are not OK (i.e. not 2xx) signal that we did not get the expected
        // information back. HTTP 401 indicates that our access token no longer is valid, whereas
        // HTTP 403, HTTP 404 and 5xx indicate one of various other issues, which we do not retry.
        if (!response.ok) {
            if (response.status === 401 && !request.retry)
                return this.refreshToken(schema, request);

            throw new Error(`Received HTTP ${response.status} response from ${endpoint}`, {
                cause: await response.text(),
            });
        }

        if (!schema)
            return true;

        const unverifiedResponseJson = await response.json();

        // Validate the |unverifiedResponseJson| in accordance with the |schema| given to this
        // method. Exceptions are considered fatal, and it's up to the caller to recover.
        return schema.parse(unverifiedResponseJson);
    }

    /**
     * Attempts to refresh the access token using the refresh token. When successful, the new
     * tokens will be persisted in settings and the database, and the original request will be
     * retried with the retry flag set to true.
     *
     * @param schema Original schema to validate Weeztix' API response with.
     * @param request Original request to issue to Weeztix' endpoint after token refresh.
     * @returns Validated response given by the Weeztix server if token renewal was successful.
     */
    private async refreshToken<T>(schema: z.ZodType<T> | undefined, request: WeeztixRequest)
        : Promise<T | boolean>
    {
        if (request.retry)
            throw new Error(`Multiple token refresh attempts for ${request.api}, aborting`);

        if (!kPendingTokenRefresh) {
            kPendingTokenRefresh = this.performTokenRefresh().finally(() => {
                kPendingTokenRefresh = undefined;
            });
        }

        const refreshed = await kPendingTokenRefresh;

        // Replace the internal state of this instance with the new token information, which will
        // allow us to immediately (re)issue the request with the newly obtained token.
        this.#settings.accessToken = refreshed.accessToken;
        this.#settings.refreshToken = refreshed.refreshToken;

        // Re-issue the request now that a refreshed token is available. We expect it to succeed.
        return this.issueRequest<T>(schema, { ...request, retry: true });
    }

    /**
     * Exchanges the current refresh token for a fresh access/refresh token pair and persists both
     * to application settings.
     */
    private async performTokenRefresh(): Promise<RefreshedWeeztixTokens> {
        const instrumentation = Instrumentation.withContext({
            integration: 'Weeztix',
            operation: kWeeztixTokenRefreshEndpoint,
        });

        // Issue a token refresh attempt to the Weeztix endpoint.
        const response = await instrumentation.instrumentedFetch(kWeeztixTokenRefreshEndpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                grant_type: 'refresh_token',
                client_id: this.#settings.clientId,
                client_secret: this.#settings.clientSecret,
                refresh_token: this.#settings.refreshToken.token,
            }),
        });

        // HTTP status codes that are not OK signal that the token could not be refreshed at all.
        // This is fatal, and we will not retry either the refresh or the API.
        if (!response.ok) {
            throw new Error(`Received HTTP ${response.status} response during token refresh`, {
                cause: await response.text(),
            });
        }

        const unverifiedResponseJson = await response.json();
        const verifiedResponse = weeztix.kRefreshTokenResponse.parse(unverifiedResponseJson);

        const accessToken = verifiedResponse.access_token;
        const accessTokenExpiration = Temporal.Now.instant().add({
            seconds: verifiedResponse.expires_in
        });

        const refreshToken = verifiedResponse.refresh_token;
        const refreshTokenExpiration = Temporal.Now.instant().add({
            seconds: verifiedResponse.refresh_token_expires_in
        });

        await Promise.all([
            writeSecrets({
                'integration-weeztix-access-token': accessToken,
                'integration-weeztix-refresh-token': refreshToken,
            }),
            writeSettings({
                'integration-weeztix-access-token-expiration':
                    accessTokenExpiration.epochMilliseconds,
                'integration-weeztix-refresh-token-expiration':
                    refreshTokenExpiration.epochMilliseconds,
            }),
        ]);

        return {
            accessToken: {
                token: accessToken,
                expiration: accessTokenExpiration,
            },
            refreshToken: {
                token: refreshToken,
                expiration: refreshTokenExpiration,
            },
        };
    }
}
