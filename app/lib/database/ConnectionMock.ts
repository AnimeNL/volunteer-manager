// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type QueryContext, type QueryType, MockQueryRunner } from 'ts-sql-query';

import { globalPoolQueryRunner } from './Connection';

type MockConnectionExpectCallback = (query: string, params: any[], context: QueryContext) => any;
type MockConnectionExpectation = { type: string; callback?: MockConnectionExpectCallback };

class QueuedMockQueryRunner extends MockQueryRunner {
    #queue: MockConnectionExpectation[];

    constructor(queue: MockConnectionExpectation[]) {
        super({ queryRunner: 'MariaDBQueryRunner', allowNestedTransactions: false });
        this.#queue = queue;
        // biome-ignore lint/correctness/useHookAtTopLevel: MockQueryRunner.useDatabase is not a React hook
        this.useDatabase('mariaDB');
    }

    protected override executeMockedQuery(
        queryType: QueryType, query: string, params: readonly unknown[], _index: number,
        context: QueryContext,
    ): unknown {
        expect(this.#queue.length).toBeGreaterThan(0);

        const { type, callback } = this.#queue.shift()!;
        expect(type).toEqual(queryType);

        return callback ? callback.call(/* thisArg= */ null, query, params as any[], context)
                        : null;
    }
}

/**
 * Method that can be used in testing environments to use a mock connection for the entire test
 * suite. Must be called in the `describe()` section of a test suite.
 *
 * Usage is straightforward: each test must declare the database queries that it expects to be
 * executed, and has a choice of mocking the result or ignoring it, which will yield a null result.
 *
 * Example:
 * ```
 * describe('MyTestSuite', () => {
 *   const mockConnection = useMockConnection();
 *   it('is supposed to store a new Pokémon in the database', async () => {
 *     mockConnection.expect('insertInto', (query, params) => 42);
 *     await db.insertInto(...);
 *   });
 * });
 * ```
 *
 * It is not allowed for queries to execute during a test which were not declared, nor is it allowed
 * to declare queries that are expected to execute which then do not execute. Both will cause the
 * test to fail.
 */
export function useMockConnection() {
    const mockConnectionQueue: MockConnectionExpectation[] = [];
    const runner = new QueuedMockQueryRunner(mockConnectionQueue);
    const mockConnection = new class {
        /**
         * Expects a query of the given `type` to be executing next in order. When this is the case,
         * the `callback` will be invoked with the given `query` and `params`. The expected return
         * type should be returned, which is dependent on the query and its expected outcome.
         */
        expect(type: QueryType, callback?: MockConnectionExpectCallback) {
            mockConnectionQueue.push({ type, callback });
        }
    };

    beforeEach(() => {
        mockConnectionQueue.splice(0, mockConnectionQueue.length);
        runner.reset();
        globalPoolQueryRunner.setOverride(runner);
    });

    afterEach(() => {
        globalPoolQueryRunner.setOverride(undefined);
        expect(mockConnectionQueue).toHaveLength(0);
    });

    return mockConnection;
}
