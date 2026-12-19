// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { NextRequest } from 'next/server';
import { notFound } from 'next/navigation';

import { validateRequest as validateTwilioRequest } from 'twilio';

import type { TwilioWebhookEndpoint } from '@lib/database';
import { checkRateLimit } from '@lib/RateLimit';
import { readSecret } from '@lib/Secrets';
import db, { tTwilioWebhookCalls } from '@lib/database';

const kMaxWebhookBodyBytes = 64 * 1024;
const kMaxUnauthenticatedBodyChars = 4 * 1024;
const kUnauthenticatedWebhookRateLimit = {
    limit: 10,
    windowSeconds: 60,
};

/**
 * Reads the request body as UTF-8 up to `maxBytes`. Returns `undefined` if the payload exceeds the
 * limit without buffering the remainder of the stream.
 */
async function readBoundedRequestBody(
    request: NextRequest, maxBytes: number): Promise<string | undefined>
{
    const contentLength = Number(request.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > maxBytes)
        return undefined;

    if (!request.body)
        return '';

    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
        const { done, value } = await reader.read();
        if (done)
            break;

        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
            await reader.cancel();
            return undefined;
        }

        chunks.push(value);
    }

    return Buffer.concat(chunks).toString('utf8');
}

/**
 * Authenticates the received request from Twilio. The `authToken` is local information used as a
 * shared secret, whereas the received `url` and `params` will be used to compute a local signature,
 * which we will then compare against the provided `signature`.
 */
function authenticateRequest(
    authToken: string, signature: string, url: string, params: URLSearchParams): boolean
{
    const objectParams: Record<string, string> = Object.create(null);
    for (const [ key, value ] of params)
        objectParams[key] = value;

    return validateTwilioRequest(authToken, signature, url, objectParams);
}

/**
 * Authenticates that the given `request` indeed was issued by Twilio, based on the signature that
 * they (hopefully) included as an HTTP header. When the authentication was successful, the request
 * will be logged, and the request's body will be returned as a string.
 */
export async function authenticateAndRecordTwilioRequest(
    request: NextRequest, endpoint: TwilioWebhookEndpoint)
{
    const authToken = await readSecret('integration-twilio-account-auth-token');
    if (!authToken)
        notFound();  // Twilio is not enabled for this instance

    const requestBody = await readBoundedRequestBody(request, kMaxWebhookBodyBytes);
    if (requestBody === undefined)
        return { authenticated: false, body: undefined };

    const requestUrl = new URL(request.url);

    // Recompose the `requestUrl`. The Volunteer Manager runs in a Docker container, to which the
    // actual requests are being forwarded by a frontend such as Nginx.
    {
        requestUrl.protocol = 'https';
        requestUrl.hostname = request.headers.get('host') || 'stewards.team';
        requestUrl.port = '443';
    }

    let body: URLSearchParams | undefined;

    let signature: string | undefined;
    let authenticated = false;

    let messageSid: string | undefined;
    let messageOriginalSid: string | undefined;

    let errorName: string | undefined;
    let errorCause: string | undefined;
    let errorMessage: string | undefined;
    let errorStack: string | undefined;

    try {
        body = new URLSearchParams(requestBody);

        signature = request.headers.get('x-twilio-signature') ?? undefined;
        if (!!signature)
            authenticated = authenticateRequest(authToken, signature, requestUrl.toString(), body);

        messageSid = body.get('MessageSid') ?? undefined;
        messageOriginalSid = body.get('OriginalRepliedMessageSid') ?? undefined;

    } catch (error: any) {
        errorName = error.name;
        errorCause = !!error.cause ? JSON.stringify(error.cause) : undefined;
        errorMessage = error.message;
        errorStack = error.stack;
    }

    const sourceIp = request.headers.get('x-forwarded-for');
    if (!authenticated) {
        const rateLimit = checkRateLimit(
            'twilio-webhook-unauth-ip', sourceIp ?? 'unknown', kUnauthenticatedWebhookRateLimit);
        if (!rateLimit.allowed)
            return { authenticated, body };
    }

    await db.insertInto(tTwilioWebhookCalls)
        .set({
            webhookCallDate: db.currentZonedDateTime(),
            webhookCallEndpoint: endpoint,
            webhookRequestSource: sourceIp,
            webhookRequestMethod: request.method,
            webhookRequestUrl: requestUrl.toString(),
            webhookRequestHeaders: JSON.stringify([ ...request.headers.entries() ]),
            webhookRequestBody: authenticated
                ? requestBody
                : requestBody.slice(0, kMaxUnauthenticatedBodyChars),

            webhookRequestSignature: signature,
            webhookRequestAuthenticated: !!authenticated,

            webhookMessageSid: messageSid,
            webhookMessageOriginalSid: messageOriginalSid,

            webhookErrorName: errorName,
            webhookErrorCause: errorCause,
            webhookErrorMessage: errorMessage,
            webhookErrorStack: errorStack,
        })
        .executeInsert();

    return { authenticated, body };
}
