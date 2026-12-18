// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Connection, Pool } from 'mariadb';

import type {
    DataTypeClass,
    DataTypeName,
    DatabaseType,
    QueryContext,
    QueryRunner,
    QueryType,
} from 'ts-sql-query';
import { MariaDBQueryRunner } from 'ts-sql-query/mariadb/mariadb';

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
        super(pool as unknown as Connection);
    }

    override get lowLevelTransactionManagementSupported(): boolean {
        return false;
    }

    // ---------------------------------------------------------------------------------------------

    protected override beginTransactionInTheDriver(): Promise<void> {
        return Promise.reject(new Error(kPoolTransactionErrorMessage));
    }

    protected override doCommit(): Promise<void> {
        return Promise.reject(new Error(kPoolTransactionErrorMessage));
    }

    protected override doRollback(): Promise<void> {
        return Promise.reject(new Error(kPoolTransactionErrorMessage));
    }

    override executeInTransaction(): Promise<never> {
        return Promise.reject(new Error(kPoolTransactionErrorMessage));
    }
}

/**
 * `ErrorReportingQueryRunner` that dispatches queries to an active test override if present, or
 * otherwise lazily initializes and delegates directly to a `ConcurrentMariaDBPoolQueryRunner`.
 * Extending `ErrorReportingQueryRunner` directly avoids nesting two `InterceptorQueryRunner`
 * wrappers on every standalone pooled query while skipping metrics and error reporting when a test
 * override is active.
 *
 * `useDatabase()`, `get database()`, and `addParam()` are deliberately handled directly on this
 * runner rather than delegating to an actual pool runner:
 *
 * - MariaDBConnection's constructor invokes `queryRunner.useDatabase('mariaDB')` at module import
 *   time when `globalConnection` is instantiated. Delegating that call would eagerly construct the
 *   MariaDB connection pool during `next build` (where no database exists) and during Vitest
 *   startup. Both are not desirable.
 *
 * - `get database()` and `addParam()` can be invoked while inspecting the connection or building a
 *   query prior to execution. Answering them directly keeps pool creation strictly lazy until the
 *   first query actually executes, and guarantees consistent MariaDB dialect metadata and `?`
 *   placeholders even when a `MockQueryRunner` override is active.
 */
export class DispatchingPoolQueryRunner extends ErrorReportingQueryRunner {
    #poolProvider: () => Pool;

    #poolQueryRunner?: QueryRunner;
    #poolQueryRunnerOverride?: QueryRunner;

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

    override onQuery(
        queryType: QueryType,
        query: string,
        params: readonly unknown[],
        context: QueryContext,
    ) {
        if (!this.#poolQueryRunnerOverride)
            return super.onQuery(queryType, query, params, context);

        return undefined;
    }

    override onQueryError(
        queryType: QueryType,
        query: string,
        params: readonly unknown[],
        error: unknown,
        payload: undefined,
        context: QueryContext,
    ) {
        if (!this.#poolQueryRunnerOverride)
            super.onQueryError(queryType, query, params, error, payload, context);
    }

    override get database(): DatabaseType {
        return 'mariaDB';
    }

    override useDatabase(database: DatabaseType): void {
        if (database !== 'mariaDB' && database !== 'mySql')
            throw new Error(`Unsupported database: ${database}`);
    }

    override addParam(
        params: unknown[],
        value: unknown,
        _type: DataTypeName | DataTypeClass | undefined,
        _context: QueryContext,
    ): string {
        params.push(value);
        return '?';
    }

    override get isMocked(): boolean {
        return this.#poolQueryRunnerOverride?.isMocked ?? false;
    }

    /**
     * Registers or clears a `QueryRunner` override (used by `ConnectionMock` in tests).
     */
    setOverride(queryRunner: QueryRunner | undefined): void {
        this.#poolQueryRunnerOverride = queryRunner;
    }

    private resolveQueryRunner(): QueryRunner {
        if (this.#poolQueryRunnerOverride)
            return this.#poolQueryRunnerOverride;

        this.#poolQueryRunner ??= new ConcurrentMariaDBPoolQueryRunner(this.#poolProvider());
        return this.#poolQueryRunner;
    }
}
