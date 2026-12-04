// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Connection, Pool } from 'mariadb';

import type { DatabaseType, QueryRunner } from 'ts-sql-query/queryRunners/QueryRunner';
import { InterceptorQueryRunner } from 'ts-sql-query/queryRunners/InterceptorQueryRunner';
import { MariaDBQueryRunner } from 'ts-sql-query/queryRunners/MariaDBQueryRunner';

import { ErrorReportingQueryRunner } from './ErrorReportingQueryRunner';

/**
 * Error message thrown when low-level transaction methods are called directly on the pooled runner.
 */
export const kPoolTransactionErrorMessage =
    'Low-level transaction methods cannot be used on the connection pool; use ' +
    'db.transaction(async tx => ...) instead.';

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

    // ---------------------------------------------------------------------------------------------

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
 * `InterceptorQueryRunner` that dispatches queries to an active test override if present, or
 * otherwise lazily initializes and delegates to an `ErrorReportingQueryRunner` wrapping
 * `ConcurrentMariaDBPoolQueryRunner`.
 */
export class DispatchingPoolQueryRunner extends InterceptorQueryRunner<undefined> {
    #override?: QueryRunner;
    #poolProvider: () => Pool;
    #poolQueryRunner?: QueryRunner;

    constructor(poolProvider: () => Pool) {
        super(undefined as unknown as QueryRunner);
        this.#poolProvider = poolProvider;

        // Replace `ChainedQueryRunner`'s own `queryRunner` data field with a dynamic getter so
        // every delegated method resolves the active runner (test override or lazy pool).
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

    /**
     * Registers or clears a `QueryRunner` override (used by `ConnectionMock` in tests).
     */
    setOverride(queryRunner: QueryRunner | undefined): void {
        this.#override = queryRunner;
    }

    /**
     * Returns whether a `QueryRunner` override is currently active.
     */
    hasOverride(): boolean {
        return !!this.#override;
    }

    private resolveQueryRunner(): QueryRunner {
        if (this.#override)
            return this.#override;

        this.#poolQueryRunner ??= new ErrorReportingQueryRunner(
            new ConcurrentMariaDBPoolQueryRunner(this.#poolProvider()));

        return this.#poolQueryRunner;
    }
}
