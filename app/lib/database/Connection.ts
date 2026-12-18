// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type Pool, type PoolConfig, createPool } from 'mariadb';

import type { QueryRunner } from 'ts-sql-query/queryRunners/QueryRunner';
import { MariaDBConnection } from 'ts-sql-query/connections/MariaDBConnection';
import { MariaDBQueryRunner } from 'ts-sql-query/queryRunners/MariaDBQueryRunner';

import { DispatchingPoolQueryRunner, kPoolTransactionErrorMessage } from './PoolQueryRunner';
import { ErrorReportingQueryRunner } from './ErrorReportingQueryRunner';
import { UtcZonedDateTimeType } from './TemporalTypeAdapter';

declare namespace globalThis {
    // Stored on `globalThis` so Next.js HMR and separate server chunks share one MariaDB pool
    // rather than leaking idle connections across module reloads.
    let animeConConnectionPool: Pool | undefined;
}

/**
 * The MariaDB connection pool configuration that should be used for the Volunteer Manager.
 */
const kConnectionPoolConfig: PoolConfig = {
    host: process.env.APP_DATABASE_SERVER,
    port: parseInt(process.env.APP_DATABASE_PORT!, 10),
    user: process.env.APP_DATABASE_USERNAME,
    password: process.env.APP_DATABASE_PASSWORD,
    database: process.env.APP_DATABASE_NAME,

    connectionLimit: 10,
    idleTimeout: /* seconds= */ 15,
    leakDetectionTimeout: /* milliseconds= */ 15_000,
    minimumIdle: 3,
    queryTimeout: /* milliseconds= */ 10_000,
    timezone: 'Z',
};

/**
 * Returns the connection pool that (may) have been created for the AnimeCon Volunteer Manager. The
 * pool is shared among the entire environment.
 */
export function getConnectionPool(): Pool | undefined {
    return globalThis.animeConConnectionPool;
}

/**
 * Returns the shared MariaDB connection pool, lazily creating it on first use.
 */
function getOrCreateConnectionPool(): Pool {
    if (!globalThis.animeConConnectionPool)
        globalThis.animeConConnectionPool = createPool(kConnectionPoolConfig);

    return globalThis.animeConConnectionPool;
}

/**
 * Type of the optional `isolationLevel` argument accepted by `MariaDBConnection.transaction()`.
 */
type TransactionIsolationLevel =
    Parameters<MariaDBConnection<'DBConnection'>['transaction']>[1];

/**
 * MariaDB connection used by the Volunteer Manager, built on `ts-sql-query`. Supports two modes:
 *
 * - Pooled (default `db` export): Standalone queries execute directly against the shared MariaDB
 *   connection pool, parallelizing implicitly up to the connection limit. Transactions are blocked.
 *
 * - Dedicated (`tx` inside `db.transaction(async tx => ...)`): Bound to a single checked-out
 *   connection from the pool for the lifetime of the transaction, committing on return, rolling
 *   back on error and releasing the connection when completed.
 *
 * Helper fragments for working with Temporal, which we use for dates and times, are provided.
 */
export class DBConnection extends MariaDBConnection<'DBConnection'> {
    #poolProvider?: () => Pool;

    constructor(queryRunner: QueryRunner, poolProvider?: () => Pool) {
        super(queryRunner);
        this.#poolProvider = poolProvider;
    }

    // ---------------------------------------------------------------------------------------------

    /**
     * Allow empty strings to be passed. Without this setting `ts-sql-query` will use NULL instead.
     */
    override allowEmptyString = true;

    /**
     * Pin generated SQL syntax to MariaDB 12.3.2 (`major * 1_000_000 + minor * 1_000 + patch`) so
     * `ts-sql-query` does not emit dialect features requiring a newer server release.
     */
    override compatibilityVersion = 12_003_002;

    /**
     * TODO: Consider installing `tsq-functions.sql` in production, development, and E2E MariaDB
     * schemas and switching this to `'installed'`, which would allow rewriting our `TIMESTAMPDIFF`
     * / `DATEDIFF` SQL fragments to Temporal's `.until()` / `.total()`.
     */
    override libraryFunctions: 'installed' | 'not installed' = 'not installed';

    // ---------------------------------------------------------------------------------------------

    /**
     * Value representing the current date and time. Evaluated on the database server.
     */
    currentZonedDateTime = () =>
        this.fragmentWithType(UtcZonedDateTimeType, 'required').sql`current_timestamp`;

    /**
     * Helper function to retrieve a string representation (YYYY-MM-DD) of a DATE column. Works for
     * both required and optional columns.
     */
    dateAsString = this.buildFragmentWithMaybeOptionalArgs(
        this.arg('plainDate', 'optional')
    ).as(value => {
        return this.fragmentWithType('string', 'optional').sql`date_format(${value}, "%Y-%m-%d")`;
    });

    /**
     * Helper function to retrieve a string representation (ISO 8601, YYYY-MM-DD) of a DATETIME or
     * TIMESTAMP column. Works for both required and optional columns.
     */
    dateTimeAsDateString = this.buildFragmentWithMaybeOptionalArgs(
        this.arg(UtcZonedDateTimeType, 'optional')
    ).as(value => {
        return this.fragmentWithType('string', 'optional').sql`date_format(${value}, "%Y-%m-%d")`;
    });

    /**
     * Helper function to retrieve a string representation (ISO 8601, YYYY-MM-DDTHH:mm:ssZ[UTC]) of
     * a DATETIME or TIMESTAMP column. Works for both required and optional columns.
     */
    dateTimeAsString = this.buildFragmentWithMaybeOptionalArgs(
        this.arg(UtcZonedDateTimeType, 'optional')
    ).as(value => {
        return this.fragmentWithType('string', 'optional')
            .sql`date_format(${value}, "%Y-%m-%dT%TZ[UTC]")`;
    });

    /**
     * Helper function to generate a deterministic pseudo-random value using MariaDB's `RAND(seed)`.
     */
    seededRandom = this.buildFragmentWithArgs(
        this.arg('int', 'required')
    ).as(seed => {
        return this.fragmentWithType('double', 'required').sql`rand(${seed})`;
    });

    // ---------------------------------------------------------------------------------------------

    /**
     * Executes `fn` inside a database transaction on a dedicated connection checked out from the
     * pool, passing that scoped `tx` connection to `fn`. The connection is always released when the
     * transaction commits or rolls back.
     */
    override async transaction<T>(
        fn: (tx: DBConnection) => T | Promise<T>,
        isolationLevel?: TransactionIsolationLevel,
    ): Promise<T> {
        if (this.isLivePool()) {
            const connection = await this.#poolProvider!().getConnection();
            const tx = new DBConnection(
                new ErrorReportingQueryRunner(new MariaDBQueryRunner(connection)));
            try {
                return await tx.runDedicatedTransaction(() => fn(tx), isolationLevel);
            } finally {
                await connection.release();
            }
        }

        return super.transaction(() => fn(this), isolationLevel);
    }

    override beginTransaction(isolationLevel?: TransactionIsolationLevel): Promise<void> {
        if (this.isLivePool())
            return Promise.reject(new Error(kPoolTransactionErrorMessage));

        return super.beginTransaction(isolationLevel);
    }

    override commit(): Promise<void> {
        if (this.isLivePool())
            return Promise.reject(new Error(kPoolTransactionErrorMessage));

        return super.commit();
    }

    override rollback(): Promise<void> {
        if (this.isLivePool())
            return Promise.reject(new Error(kPoolTransactionErrorMessage));

        return super.rollback();
    }

    private runDedicatedTransaction<T>(
        fn: () => T | Promise<T>,
        isolationLevel?: TransactionIsolationLevel,
    ): Promise<T> {
        return super.transaction(fn, isolationLevel);
    }

    // ---------------------------------------------------------------------------------------------

    private isLivePool(): boolean {
        return !!this.#poolProvider && !this.queryRunner.isMocked();
    }
}

/**
 * The shared `DispatchingPoolQueryRunner` backing `globalConnection`. Exposed internally for
 * `ConnectionMock` to install and query test overrides without polluting `globalThis`.
 */
export const globalPoolQueryRunner = new DispatchingPoolQueryRunner(getOrCreateConnectionPool);

/**
 * The global connection that should be used by the Volunteer Manager. The connection pool is lazily
 * initialized on first use and each standalone query executes directly against the pool, allowing
 * implicit parallelization up to `connectionLimit`. Use `db.transaction(async tx => ...)` whenever
 * multiple statements must share a single dedicated connection.
 */
export const globalConnection = new DBConnection(globalPoolQueryRunner, getOrCreateConnectionPool);
