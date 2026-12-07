// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { NextRequest } from 'next/server';

import twilio from 'twilio';

import { authenticateAndRecordTwilioRequest } from '../authenticateAndRecordTwilioRequest';
import { handleInboundMessage } from './handleInboundMessage';

import { kTwilioWebhookEndpoint } from '@lib/database/Types';

/**
 * Webhook invoked when an inbound message has been received over one of our communication channels,
 * generally SMS, RCS, or WhatsApp. An immediate response is expected.
 */
export async function POST(request: NextRequest) {
    const { authenticated, body } =
        await authenticateAndRecordTwilioRequest(request, kTwilioWebhookEndpoint.Inbound);

    if (!authenticated || !body) {
        return new Response(undefined, {
            status: /* HTTP Forbidden= */ 403,
        });
    }

    const reply = await handleInboundMessage(body);

    const response = new twilio.twiml.MessagingResponse();
    if (reply)
        response.message(reply);

    return new Response(response.toString(), {
        headers: [
            [ 'Content-Type', 'text/xml' ],
        ],
        status: /* HTTP OK= */ 200,
    });
}
