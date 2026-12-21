// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { after } from 'next/server';
import { headers } from 'next/headers';

import type { LogMessage } from './LogMessage';
import { kSkipErrorReportingMetadata } from '@lib/database/ErrorReportingQueryRunner';
import { truncateToByteLength } from '@lib/database/Utilities';
import db, { tLogs } from '@lib/database';

import { kLogDifferencesSchema, kLogPayloadRecord } from './LogTypes';

interface SerialisedLogPayload {
    /**
     * Serialised and byte-truncated parameter payload, if present.
     */
    parameters?: string;

    /**
     * Serialised and byte-truncated diff payload, if present.
     */
    diff?: string;
}

/**
 * Validates, serialises, and truncates the `diff` and `parameters` payloads of `message`.
 */
function serialiseLogMessage(message: LogMessage): SerialisedLogPayload {
    let diff: string | undefined;
    if (!!message.diff) {
        const normalisedDiff = kLogDifferencesSchema.parse(message.diff);
        diff = truncateToByteLength(JSON.stringify(normalisedDiff));
    }

    let parameters: string | undefined;
    if (!!message.parameters) {
        const normalisedParameters = kLogPayloadRecord.parse(message.parameters);
        parameters = truncateToByteLength(JSON.stringify(normalisedParameters));
    }

    return { parameters, diff };
}

/**
 * Persists the given `message` and its pre-serialised payload to the logs table, enriching it
 * with the given request metadata when available.
 */
async function insertLogEntry(
    message: LogMessage, payload: SerialisedLogPayload,
    logSourceIpAddress: string | null, logSourceUserAgent: string | null): Promise<void>
{
    await db.insertInto(tLogs)
        .values({
            logType: message.type,
            logSeverity: message.severity,
            logSourceUserId: message.initiatorUserId,
            logSourceIpAddress,
            logSourceUserAgent:
                logSourceUserAgent ? truncateToByteLength(logSourceUserAgent) : null,
            logTargetUserId: message.affectedUserId,
            logData: payload.parameters,
            logDiff: payload.diff,
        })
        .customizeQuery({
            queryExecutionMetadata: message.type === 'DatabaseError'
                ? kSkipErrorReportingMetadata
                : undefined,
        })
        .executeInsert();
}

/**
 * Records the given `message` after the current Next.js request has finished.
 */
export function RecordAfterRequestFinished(message: LogMessage): void {
    const payload = serialiseLogMessage(message);

    after(async () => {
        try {
            const requestHeaders = await headers();
            await insertLogEntry(
                message, payload,
                requestHeaders.get('x-forwarded-for'),
                requestHeaders.get('user-agent'));
        } catch (logError) {
            console.error('[LogRecorder] Unable to record log entry:', logError);
        }
    });
}

/**
 * Records the given `message` immediately, and block on the database write being complete.
 */
export async function RecordImmediately(message: LogMessage): Promise<void> {
    const payload = serialiseLogMessage(message);

    let logSourceIpAddress: string | null = null;
    let logSourceUserAgent: string | null = null;

    try {
        const requestHeaders = await headers();

        logSourceIpAddress = requestHeaders.get('x-forwarded-for');
        logSourceUserAgent = requestHeaders.get('user-agent');

    } catch (_error) {
        // IP address and user agent information are not available for uses of this function that
        // aren't in a Next.js request path, so we ignore the |_error|.
    }

    await insertLogEntry(message, payload, logSourceIpAddress, logSourceUserAgent);
}
