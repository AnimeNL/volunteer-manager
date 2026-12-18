// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type QueryContext, type QueryType, InterceptorQueryRunner } from 'ts-sql-query';

import { kSensitiveParameterMetadata } from './ColumnCrypto';

/**
 * Listener invoked whenever a database query fails.
 */
type DatabaseQueryErrorListener = (
    queryType: QueryType, query: string, params: readonly unknown[], error: Error,
    queryStack?: string) => void;

/**
 * Raw entry stored in the bounded query log ring buffer.
 */
interface RawQueryLogEntry {
    queryType: QueryType;
    query: string;
    timestampMs: number;
}

/**
 * Fixed-capacity ring buffer storing the most recent database queries in O(1) time.
 */
interface QueryLogRingBuffer {
    entries: (RawQueryLogEntry | undefined)[];
    head: number;
    count: number;
}

declare namespace globalThis {
    let animeConQueryCount: number | undefined;
    let animeConQueryErrorListener: DatabaseQueryErrorListener | undefined;
    let animeConQueryLog: QueryLogRingBuffer | undefined;
}

/**
 * Query execution metadata attached to error-log inserts to prevent recursive error reporting.
 */
export const kSkipErrorReportingMetadata = { skipErrorReporting: true } as const;

/**
 * Number of database queries that should be stored in the internal log.
 */
const kQueryLogSize = parseInt(process.env.APP_DATABASE_QUERY_LOG || '0', /* radix= */ 10);

/**
 * Intercepts execution of queries to record metrics, maintain an optional rolling query log, and
 * notify the registered error listener whenever a query fails.
 */
export class ErrorReportingQueryRunner extends InterceptorQueryRunner<undefined> {
    override onQuery(
        queryType: QueryType,
        query: string,
        _params: readonly unknown[],
        _context: QueryContext,
    ) {
        globalThis.animeConQueryCount ??= 0;
        globalThis.animeConQueryCount++;

        if (kQueryLogSize > 0) {
            globalThis.animeConQueryLog ??= {
                entries: new Array(kQueryLogSize),
                head: 0,
                count: 0,
            };

            const log = globalThis.animeConQueryLog;
            log.entries[log.head] = {
                queryType,
                query,
                timestampMs: Date.now(),
            };

            log.head = (log.head + 1) % kQueryLogSize;
            if (log.count < kQueryLogSize)
                log.count++;
        }

        return undefined;
    }

    override onQueryResult() {}

    override onQueryError(
        queryType: QueryType,
        query: string,
        params: readonly unknown[],
        error: unknown,
        _payload: undefined,
        context: QueryContext,
    ) {
        const metadata = context.executionMetadata as { skipErrorReporting?: boolean } | undefined;
        if (metadata?.skipErrorReporting)
            return;  // prevent recursion from error log writes

        const normalizedError = error instanceof Error ? error : new Error(String(error));
        const redactedParams = params.map((value, index) =>
            context.getParam?.(index)?.getMetadata(kSensitiveParameterMetadata)
                ? '[REDACTED]'
                : value);

        globalThis.animeConQueryErrorListener?.(
            queryType, query, redactedParams, normalizedError, context.executionStack);
    }
}

/**
 * Registers or clears the listener invoked whenever a database query fails.
 */
export function setDatabaseQueryErrorListener(
    listener: DatabaseQueryErrorListener | undefined): void
{
    globalThis.animeConQueryErrorListener = listener;
}

/**
 * Returns the total number of queries that has been executed on the Volunteer Manager.
 */
export function getQueryCount(): number {
    return globalThis.animeConQueryCount ?? 0;
}

/**
 * Returns the most recently executed queries when environment configuration has enabled this.
 */
export function getQueryLog() {
    const log = globalThis.animeConQueryLog;
    if (!log || log.count === 0)
        return [];

    const capacity = log.entries.length;
    const result: { queryType: QueryType; query: string; timestamp: Temporal.Instant }[] =
        new Array(log.count);

    for (let i = 0; i < log.count; ++i) {
        const index = (log.head - 1 - i + capacity) % capacity;
        const entry = log.entries[index]!;

        result[i] = {
            queryType: entry.queryType,
            query: entry.query,
            timestamp: Temporal.Instant.fromEpochMilliseconds(entry.timestampMs),
        };
    }

    return result;
}
