// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { InterceptorQueryRunner } from 'ts-sql-query/queryRunners/InterceptorQueryRunner';
import { type QueryType, getQueryExecutionStack } from 'ts-sql-query/queryRunners/QueryRunner';

/**
 * Listener invoked whenever a database query fails.
 */
type DatabaseQueryErrorListener = (
    queryType: QueryType, query: string, params: any[], error: Error, queryStack?: string) => void;

declare namespace globalThis {
    let animeConQueryCount: number | undefined;
    let animeConQueryErrorListener: DatabaseQueryErrorListener | undefined;
    let animeConQueryLog: {
        queryType: QueryType;
        query: string;
        timestamp: Temporal.Instant;
    }[];
}

/**
 * Number of database queries that should be stored in the internal log.
 */
const kQueryLogSize = parseInt(process.env.APP_DATABASE_QUERY_LOG || '0', /* radix= */ 10);

/**
 * Intercepts execution of queries to record metrics, maintain an optional rolling query log, and
 * notify the registered error listener whenever a query fails.
 */
export class ErrorReportingQueryRunner extends InterceptorQueryRunner<undefined> {
    override onQuery(queryType: QueryType, query: string, params: any[]) {
        globalThis.animeConQueryCount ??= 0;
        globalThis.animeConQueryCount++;

        if (kQueryLogSize > 0) {
            globalThis.animeConQueryLog ??= [];
            globalThis.animeConQueryLog.unshift({
                queryType, query,
                timestamp: Temporal.Now.instant(),
            });

            if (globalThis.animeConQueryLog.length > kQueryLogSize)
                globalThis.animeConQueryLog.pop();
        }

        return undefined;
    }

    override onQueryResult() {}

    override onQueryError(queryType: QueryType, query: string, params: any[], error: Error) {
        if (query.includes('DatabaseError') || params.includes('DatabaseError'))
            return;  // prevent recursion

        if (queryType === 'insert' && query.includes('error_logs'))
            return;  // prevent cascading from error log writes

        globalThis.animeConQueryErrorListener?.(
            queryType, query, params, error, getQueryExecutionStack(query, params));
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
    return globalThis.animeConQueryLog ?? [];
}
