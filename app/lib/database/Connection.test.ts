// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Pool, PoolConnection } from 'mariadb';
import { type QueryContext, MockQueryRunner, Table } from 'ts-sql-query';

import { ConcurrentMariaDBPoolQueryRunner, kPoolTransactionErrorMessage } from './PoolQueryRunner';
import { DBConnection } from './Connection';
import {
    ErrorReportingQueryRunner, getQueryCount, kSkipErrorReportingMetadata,
    setDatabaseQueryErrorListener,
} from './ErrorReportingQueryRunner';
import { LogBuilder } from '@lib/log';
import { createEncryptedColumnType } from './ColumnCrypto';
import { useMockConnection } from './ConnectionMock';
import { tHotels, tLogs } from './index';

import { kLogSeverity } from '@lib/ErrorLog';

import { kMaxTextColumnByteLength } from './Utilities';

describe('Connection', () => {
    const mockConnection = useMockConnection();

    it('truncates oversized DatabaseError log payloads and avoids recursion', async () => {
        setDatabaseQueryErrorListener((_queryType, query, params, error) => {
            LogBuilder.for('DatabaseError')
                .withSeverity('Error')
                .recordImmediately({
                    message: error.message,
                    stack: error.stack,
                    query,
                    params: params.map(param => String(param)),
                });
        });

        try {
            let recordedParams: unknown[] | undefined;
            const done = new Promise<void>(resolve => {
                mockConnection.expect('insert', (_query, params) => {
                    recordedParams = params;
                    resolve();
                    return 1;
                });
            });

            const failingRunner = new ErrorReportingQueryRunner(new MockQueryRunner(() => {
                throw new Error('Data too long for column \'log_output\' at row 1');
            }));

            const context = {} as QueryContext;
            const skipContext = {
                executionMetadata: kSkipErrorReportingMetadata,
            } as unknown as QueryContext;

            // Should not trigger any `mockConnection` query when `skipErrorReporting` is set.
            await expect(
                failingRunner.executeQuery(
                    'insert', 'insert into logs values (?)', [ 'DatabaseError' ], skipContext)
            ).rejects.toThrow('Data too long');

            // Should not cascade when inserting into `error_logs` fails with `skipErrorReporting`.
            await expect(
                failingRunner.executeQuery(
                    'insert', 'insert into error_logs values (?)', [ 'Server' ], skipContext)
            ).rejects.toThrow('Data too long');

            // Should truncate `log_data` to fit within MariaDB's `TEXT` byte limit.
            await expect(
                failingRunner.executeQuery(
                    'insert',
                    'insert into integrations_logs (log_output, row_id) values (?, ?)',
                    [ 'あ'.repeat(30000), 42 ],
                    context)
            ).rejects.toThrow('Data too long');

            await done;

            expect(recordedParams).toBeDefined();
            expect(recordedParams![0]).toBe('DatabaseError');

            const serializedData = recordedParams![6] as string;
            expect(Buffer.byteLength(serializedData, 'utf8')).toBeLessThanOrEqual(
                kMaxTextColumnByteLength);
            expect(serializedData).not.toContain('\ufffd');
        } finally {
            setDatabaseQueryErrorListener(undefined);
        }
    });

    it('redacts encrypted column parameters in database error reports', async () => {
        const kEnvVar = 'APP_TEST_ERROR_REDACTION_KEYS';
        vi.stubEnv(kEnvVar, '1:F4y%8wsHR!_fRML4Dg;ilT4{H2J5sSf<');

        const SecretType = createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'secrets',
            column: 'secret_value',
            typeName: 'EncryptedTestSecret',
        });

        const tSecrets = new class extends Table<DBConnection, 'TSecrets'> {
            label = this.column('label', 'string');
            secret = this.column('secret_value', SecretType);
            constructor() { super('secrets'); }
        }();

        let capturedParams: readonly unknown[] | undefined;
        setDatabaseQueryErrorListener((_queryType, _query, params) => {
            capturedParams = params;
        });

        try {
            const runner = new MockQueryRunner(() => {
                throw new Error('Simulated insert failure');
            }, { queryRunner: 'MariaDBQueryRunner' });
            // biome-ignore lint/correctness/useHookAtTopLevel: MockQueryRunner.useDatabase is not a React hook
            runner.useDatabase('mariaDB');

            const conn = new DBConnection(new ErrorReportingQueryRunner(runner));
            await expect(
                conn.insertInto(tSecrets)
                    .values({ label: 'public-label', secret: 'super-secret-value' })
                    .executeInsert()
            ).rejects.toThrow('Simulated insert failure');

            expect(capturedParams).toEqual([ 'public-label', '[REDACTED]' ]);
        } finally {
            setDatabaseQueryErrorListener(undefined);
            vi.unstubAllEnvs();
        }
    });
});

describe('ConcurrentMariaDBPoolQueryRunner & transactions', () => {
    function createFakePool() {
        const events: string[] = [];

        const fakeConnection = {
            beginTransaction: vi.fn(async () => { events.push('conn:begin'); }),
            commit: vi.fn(async () => { events.push('conn:commit'); }),
            rollback: vi.fn(async () => { events.push('conn:rollback'); }),
            release: vi.fn(async () => { events.push('conn:release'); }),
            query: vi.fn(async (options: { sql: string }): Promise<any[]> => {
                events.push(`conn:query:${options.sql.slice(0, 6).toLowerCase()}`);
                return [];
            }),
        };

        const fakePool = {
            query: vi.fn(async (options: { sql: string }): Promise<any[]> => {
                events.push(`pool:query:${options.sql.slice(0, 6).toLowerCase()}`);
                return [];
            }),
            getConnection: vi.fn(async () => {
                events.push('pool:getConnection');
                return fakeConnection as unknown as PoolConnection;
            }),
        };

        const connection = new DBConnection(
            new ErrorReportingQueryRunner(
                new ConcurrentMariaDBPoolQueryRunner(fakePool as unknown as Pool)),
            () => fakePool as unknown as Pool);

        return { connection, events, fakeConnection, fakePool };
    }

    it('runs standalone queries in parallel directly on the pool', async () => {
        const { connection, fakePool } = createFakePool();
        const initialCount = getQueryCount();

        let resolveFirst!: (rows: any[]) => void;
        let resolveSecond!: (rows: any[]) => void;

        fakePool.query
            .mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
            .mockImplementationOnce(() => new Promise(resolve => { resolveSecond = resolve; }));

        const firstPromise = connection.selectFrom(tHotels)
            .select({ hotelName: tHotels.hotelName })
            .executeSelectMany();
        const secondPromise = connection.selectFrom(tHotels)
            .select({ hotelName: tHotels.hotelName })
            .executeSelectMany();

        // Both queries must be in-flight simultaneously without checking out a dedicated connection.
        expect(fakePool.query).toHaveBeenCalledTimes(2);
        expect(fakePool.getConnection).not.toHaveBeenCalled();

        resolveSecond([ { hotelName: 'Second Hotel' } ]);
        resolveFirst([ { hotelName: 'First Hotel' } ]);

        const [ first, second ] = await Promise.all([ firstPromise, secondPromise ]);
        expect(first).toEqual([ { hotelName: 'First Hotel' } ]);
        expect(second).toEqual([ { hotelName: 'Second Hotel' } ]);
        expect(getQueryCount()).toBe(initialCount + 2);
    });

    it('runs queries inside db.transaction(async tx => ...) on one connection', async () => {
        const { connection, events, fakeConnection, fakePool } = createFakePool();
        const initialCount = getQueryCount();

        fakeConnection.query
            .mockResolvedValueOnce([ { hotelId: 42 } ])
            .mockResolvedValueOnce([ { hotelName: 'Scoped Hotel' } ]);

        const result = await connection.transaction(async tx => {
            const insertId = await tx.insertInto(tHotels).values({
                eventId: 1,
                hotelName: 'Scoped Hotel',
                hotelDescription: 'Scoped',
                hotelRoomName: 'Room',
                hotelRoomPeople: 2,
                hotelRoomPrice: 10000,
                hotelRoomPrivate: false,
            }).returningLastInsertedId().executeInsert();

            const row = await tx.selectFrom(tHotels)
                .select({ hotelName: tHotels.hotelName })
                .executeSelectNoneOrOne();

            return { insertId, hotelName: row?.hotelName };
        });

        expect(result).toEqual({ insertId: 42, hotelName: 'Scoped Hotel' });
        expect(fakePool.getConnection).toHaveBeenCalledTimes(1);
        expect(fakePool.query).not.toHaveBeenCalled();
        expect(events).toEqual([
            'pool:getConnection',
            'conn:begin',
            'conn:commit',
            'conn:release',
        ]);
        // beginTransaction + insert + select + commit = 4 intercepted operations.
        expect(getQueryCount()).toBe(initialCount + 4);
    });

    it('rolls back, reports errors, and releases the connection when a transaction fails', async () => {
        const { connection, events, fakeConnection } = createFakePool();
        const queryErrorListener = vi.fn();
        setDatabaseQueryErrorListener(queryErrorListener);

        try {
            fakeConnection.query.mockRejectedValueOnce(new Error('Duplicate entry'));

            await expect(connection.transaction(async tx => {
                await tx.insertInto(tLogs).values({
                    logType: 'test',
                    logSeverity: kLogSeverity.Info,
                }).executeInsert();
            })).rejects.toThrow('Duplicate entry');

            expect(queryErrorListener).toHaveBeenCalledTimes(1);
            expect(queryErrorListener.mock.calls[0][4]).toContain('Connection.test.ts');
            expect(events).toEqual([
                'pool:getConnection',
                'conn:begin',
                'conn:rollback',
                'conn:release',
            ]);
        } finally {
            setDatabaseQueryErrorListener(undefined);
        }
    });

    it('rejects nested tx.transaction() without acquiring a second pool connection', async () => {
        const { connection, events, fakePool } = createFakePool();

        await expect(connection.transaction(async tx => {
            await tx.transaction(async () => 'nested');
        })).rejects.toThrow('Nested transactions not supported');

        expect(fakePool.getConnection).toHaveBeenCalledTimes(1);
        expect(events).toEqual([
            'pool:getConnection',
            'conn:begin',
            'conn:rollback',
            'conn:release',
        ]);
    });

    it('rejects low-level transaction methods on the pooled DBConnection', async () => {
        const { connection, fakePool } = createFakePool();

        await expect(connection.beginTransaction()).rejects.toThrow(kPoolTransactionErrorMessage);
        await expect(connection.commit()).rejects.toThrow(kPoolTransactionErrorMessage);
        await expect(connection.rollback()).rejects.toThrow(kPoolTransactionErrorMessage);
        expect(fakePool.getConnection).not.toHaveBeenCalled();
    });

    it('records recent queries newest-first in a bounded ring buffer', async () => {
        vi.stubEnv('APP_DATABASE_QUERY_LOG', '3');
        vi.resetModules();

        const previousLog = (globalThis as any).animeConQueryLog;
        (globalThis as any).animeConQueryLog = undefined;

        try {
            const { ErrorReportingQueryRunner: Runner, getQueryLog } =
                await import('./ErrorReportingQueryRunner');
            const runner = new Runner(new MockQueryRunner(() => []));
            const context = {} as QueryContext;

            await runner.executeQuery('selectManyRows', 'SELECT 1', [], context);
            await runner.executeQuery('selectManyRows', 'SELECT 2', [], context);
            expect(getQueryLog().map(entry => entry.query)).toEqual([ 'SELECT 2', 'SELECT 1' ]);

            await runner.executeQuery('selectManyRows', 'SELECT 3', [], context);
            await runner.executeQuery('selectManyRows', 'SELECT 4', [], context);

            const log = getQueryLog();
            expect(log.map(entry => entry.query)).toEqual([ 'SELECT 4', 'SELECT 3', 'SELECT 2' ]);
            expect(log[0].timestamp).toBeInstanceOf(Temporal.Instant);
        } finally {
            (globalThis as any).animeConQueryLog = previousLog;
            vi.unstubAllEnvs();
        }
    });
});
