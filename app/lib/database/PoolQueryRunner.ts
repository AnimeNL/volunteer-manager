// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type Connection, type Pool, type PoolConfig, createPool } from 'mariadb';

import type { DatabaseType, QueryRunner } from 'ts-sql-query/queryRunners/QueryRunner';
import { InterceptorQueryRunner } from 'ts-sql-query/queryRunners/InterceptorQueryRunner';
import { MariaDBQueryRunner } from 'ts-sql-query/queryRunners/MariaDBQueryRunner';

import { ErrorReportingQueryRunner } from './ErrorReportingQueryRunner';

declare namespace globalThis {
    let animeConConnectionPool: Pool | undefined;
    let animeConPoolQueryRunner: QueryRunner | undefined;
    let animeConQueryRunnerOverride: QueryRunner | undefined;
}

/**
 * Error message thrown when low-level transaction methods are called directly on the pooled runner.
 */
export const kPoolTransactionErrorMessage =
    'Low-level transaction methods cannot be used on the connection pool; use ' +
    'db.transaction(async tx => ...) instead.';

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
    dateStrings: true,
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
export function getOrCreateConnectionPool(): Pool {
    if (!globalThis.animeConConnectionPool)
        globalThis.animeConConnectionPool = createPool(kConnectionPoolConfig);

    return globalThis.animeConConnectionPool;
}

/**
 * Registers or clears a `QueryRunner` override (used by `ConnectionMock` in tests).
 */
export function setQueryRunnerOverride(queryRunner: QueryRunner | undefined): void {
    globalThis.animeConQueryRunnerOverride = queryRunner;
}

/**
 * Returns whether a `QueryRunner` override is currently active.
 */
export function hasQueryRunnerOverride(): boolean {
    return !!globalThis.animeConQueryRunnerOverride;
}

/**
 * Stateless `QueryRunner` backed directly by `mariadb`'s `Pool.query()`. Each query acquires a free
 * connection from the pool, queues automatically when `connectionLimit` is reached, executes, and
 * releases the connection—allowing implicit parallelization across the pool without shared mutable
 * state. Transactions must use `db.transaction(async tx => ...)`.
 */
export class ConcurrentMariaDBPoolQueryRunner extends MariaDBQueryRunner {
    constructor(pool: Pool) {
        // `mariadb`'s `Pool.query()` has the identical signature and return shape as
        // `Connection.query()`, while managing per-query connection checkout and release.
        super(pool as unknown as Connection, 'mariaDB');
    }

    override lowLevelTransactionManagementSupported(): boolean {
        return false;
    }

    override doBeginTransaction(): Promise<void> {
        return Promise.reject(new Error(kPoolTransactionErrorMessage));
    }

    override doCommit(): Promise<void> {
        return Promise.reject(new Error(kPoolTransactionErrorMessage));
    }

    override doRollback(): Promise<void> {
        return Promise.reject(new Error(kPoolTransactionErrorMessage));
    }

    override executeInTransaction(): Promise<never> {
        return Promise.reject(new Error(kPoolTransactionErrorMessage));
    }
}

/**
 * `InterceptorQueryRunner` that dispatches queries to the active test override if present, or
 * otherwise lazily initializes and delegates to the shared `ErrorReportingQueryRunner` wrapping
 * `ConcurrentMariaDBPoolQueryRunner`.
 */
export class DispatchingPoolQueryRunner extends InterceptorQueryRunner<undefined> {
    constructor() {
        super(undefined as unknown as QueryRunner);

        // Replace `ChainedQueryRunner`'s own `queryRunner` data field with a dynamic getter so
        // every delegated method resolves the active runner (mock override or lazy pool).
        Object.defineProperty(this, 'queryRunner', {
            get: () => this.resolveQueryRunner(),
            configurable: true,
        });
    }

    override onQuery() { return undefined; }
    override onQueryResult() {}
    override onQueryError() {}

    override get database(): DatabaseType {
        return 'mariaDB';
    }

    override useDatabase(database: DatabaseType): void {
        if (database !== 'mariaDB' && database !== 'mySql')
            throw new Error(`Unsupported database: ${database}`);
    }

    override addParam(params: any[], value: any): string {
        params.push(value);
        return '?';
    }

    // ---------------------------------------------------------------------------------------------

    private resolveQueryRunner(): QueryRunner {
        if (globalThis.animeConQueryRunnerOverride)
            return globalThis.animeConQueryRunnerOverride;

        if (!globalThis.animeConPoolQueryRunner) {
            globalThis.animeConPoolQueryRunner = new ErrorReportingQueryRunner(
                new ConcurrentMariaDBPoolQueryRunner(getOrCreateConnectionPool()));
        }

        return globalThis.animeConPoolQueryRunner;
    }
}
