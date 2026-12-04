// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Pool } from 'mariadb';

import type { QueryRunner } from 'ts-sql-query/queryRunners/QueryRunner';
import { MariaDBConnection } from 'ts-sql-query/connections/MariaDBConnection';
import { MariaDBQueryRunner } from 'ts-sql-query/queryRunners/MariaDBQueryRunner';

import { ErrorReportingQueryRunner } from './ErrorReportingQueryRunner';
import { DispatchingPoolQueryRunner, getOrCreateConnectionPool, hasQueryRunnerOverride,
    kPoolTransactionErrorMessage } from './PoolQueryRunner';

/**
 * Type of the optional `isolationLevel` argument accepted by `MariaDBConnection.transaction()`.
 */
type TransactionIsolationLevel =
    Parameters<MariaDBConnection<'DBConnection'>['transaction']>[1];

/**
 * The DBConnection class encapsulates the pooled or transactional connection to the MariaDB / MySQL
 * server that the Volunteer Manager will use. Queries can be executed by using the `sql` template
 * literal tag, which automatically turns a query in a native MySQL parameterized query to prevent
 * SQL injections. Alternatively (and recommended) is use of the query building facilities.
 */
export class DBConnection extends MariaDBConnection<'DBConnection'> {
    #poolProvider?: () => Pool;

    constructor(queryRunner: QueryRunner, poolProvider?: () => Pool) {
        super(queryRunner);
        this.#poolProvider = poolProvider;
    }

    /**
     * Allow empty strings to be passed. Without this setting `ts-sql-query` will use NULL instead.
     */
    override allowEmptyString = true;

    /**
     * Value representing the current date and time. Evaluated on the database server.
     */
    currentZonedDateTime = () =>
        this.fragmentWithType<Temporal.ZonedDateTime>(
            'customLocalDateTime', 'ZonedDateTime', 'required').sql`current_timestamp`;

    /**
     * Helper function to retrieve a string representation (YYYY-MM-DD) of a DATE column. Works for
     * both required and optional columns.
     */
    dateAsString = this.buildFragmentWithMaybeOptionalArgs(
        this.arg<Temporal.PlainDate>('customLocalDate', 'PlainDate', 'optional')
    ).as(value => {
        return this.fragmentWithType('string', 'optional').sql`date_format(${value}, "%Y-%m-%d")`;
    });

    /**
     * Helper function to retrieve a string representation (ISO 8601, YYYY-MM-DD) of a DATETIME or
     * TIMESTAMP column. Works for both required and optional columns.
     */
    dateTimeAsDateString = this.buildFragmentWithMaybeOptionalArgs(
        this.arg<Temporal.ZonedDateTime>('customLocalDateTime', 'ZonedDateTime', 'optional')
    ).as(value => {
        return this.fragmentWithType('string', 'optional').sql`date_format(${value}, "%Y-%m-%d")`;
    });

    /**
     * Helper function to retrieve a string representation (ISO 8601, YYYY-MM-DDTHH:mm:ssZ[UTC]) of
     * a DATETIME or TIMESTAMP column. Works for both required and optional columns.
     */
    dateTimeAsString = this.buildFragmentWithMaybeOptionalArgs(
        this.arg<Temporal.ZonedDateTime>('customLocalDateTime', 'ZonedDateTime', 'optional')
    ).as(value => {
        return this.fragmentWithType('string', 'optional')
            .sql`date_format(${value}, "%Y-%m-%dT%TZ[UTC]")`;
    });

    /**
     * Executes `fn` inside a database transaction on a dedicated connection checked out from the
     * pool, passing that scoped `tx` connection to `fn`. The connection is always released when the
     * transaction commits or rolls back.
     */
    override async transaction<T>(
        fn: (tx: DBConnection) => T | Promise<T>,
        isolationLevel?: TransactionIsolationLevel,
    ): Promise<T> {
        if (this.#poolProvider && !hasQueryRunnerOverride()) {
            const connection = await this.#poolProvider().getConnection();
            const tx = new DBConnection(
                new ErrorReportingQueryRunner(new MariaDBQueryRunner(connection)));
            try {
                return await tx.#runDedicatedTransaction(() => fn(tx), isolationLevel);
            } finally {
                await connection.release();
            }
        }

        return super.transaction(() => fn(this), isolationLevel);
    }

    override beginTransaction(isolationLevel?: TransactionIsolationLevel): Promise<void> {
        if (this.#poolProvider && !hasQueryRunnerOverride())
            return Promise.reject(new Error(kPoolTransactionErrorMessage));

        return super.beginTransaction(isolationLevel);
    }

    override commit(): Promise<void> {
        if (this.#poolProvider && !hasQueryRunnerOverride())
            return Promise.reject(new Error(kPoolTransactionErrorMessage));

        return super.commit();
    }

    override rollback(): Promise<void> {
        if (this.#poolProvider && !hasQueryRunnerOverride())
            return Promise.reject(new Error(kPoolTransactionErrorMessage));

        return super.rollback();
    }

    #runDedicatedTransaction<T>(
        fn: () => T | Promise<T>,
        isolationLevel?: TransactionIsolationLevel,
    ): Promise<T> {
        return super.transaction(fn, isolationLevel);
    }
}

/**
 * The global connection that should be used by the Volunteer Manager. The connection pool is lazily
 * initialized on first use and each standalone query executes directly against the pool, allowing
 * implicit parallelization up to `connectionLimit`. Use `db.transaction(async tx => ...)` whenever
 * multiple statements must share a single dedicated connection.
 */
export const globalConnection = new DBConnection(
    new DispatchingPoolQueryRunner(),
    getOrCreateConnectionPool);

export { ErrorReportingQueryRunner, getQueryCount, getQueryLog, setDatabaseQueryErrorListener }
    from './ErrorReportingQueryRunner';
export { getConnectionPool } from './PoolQueryRunner';
export { isMockConnection, useMockConnection } from './ConnectionMock';
