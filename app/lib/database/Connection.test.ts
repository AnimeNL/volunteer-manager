// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Pool, PoolConnection } from 'mariadb';
import { MockQueryRunner } from 'ts-sql-query/queryRunners/MockQueryRunner';

import { ConcurrentMariaDBPoolQueryRunner } from './PoolQueryRunner';
import { DBConnection } from './Connection';
import { ErrorReportingQueryRunner, getQueryCount, setDatabaseQueryErrorListener }
    from './ErrorReportingQueryRunner';
import { LogBuilder } from '@lib/log';
import { useMockConnection } from './ConnectionMock';
import db, { tHotels, tLogs } from './index';

import { kLogSeverity } from '@lib/ErrorLog';
import { kMaxTextColumnByteLength } from './Utilities';
import { kPoolTransactionErrorMessage } from './PoolQueryRunner';

describe('Connection', () => {
    const mockConnection = useMockConnection();

    it('is able to intercept queries using the `useMockConnection` mechanism', async () => {
        mockConnection.expect('selectOneRow');
        {
            const result = await db.selectFrom(tHotels).select({
                eventId: tHotels.eventId,
                hotelName: tHotels.hotelName,
            }).executeSelectNoneOrOne();

            expect(result).toBeNull();
        }

        mockConnection.expect('selectOneRow',
            (query, params) => ({ eventId: 42, hotelName: 'Fancy Hotel' }));
        {
            const result = await db.selectFrom(tHotels).select({
                eventId: tHotels.eventId,
                hotelName: tHotels.hotelName,
            }).executeSelectNoneOrOne();

            expect(result).not.toBeNull();
            expect(result?.eventId).toBe(42);
            expect(result?.hotelName).toBe('Fancy Hotel');
        }

        mockConnection.expect('insertReturningLastInsertedId', (query, params) => 42);
        {
            const result = await db.insertInto(tHotels).values({
                eventId: 1,
                hotelName: 'Fancy Hotel',
                hotelDescription: 'A super fancy hotel',
                hotelRoomName: 'Fancy Room',
                hotelRoomPeople: 2,
                hotelRoomPrice: 18000,
                hotelRoomPrivate: false,
            }).returningLastInsertedId().executeInsert();

            expect(result).toEqual(42);
        }
    });

    it('should be able to work with custom enums we include in the generation tool', async () => {
        mockConnection.expect('insert', () => /* insertId= */ 9001);
        mockConnection.expect('selectOneRow', () => ({ severity: kLogSeverity.Warning }));

        const insertResult = await db.insertInto(tLogs).values({
            logType: 'my-log-type',
            logSeverity: kLogSeverity.Info,
        }).executeInsert();

        expect(insertResult).toEqual(9001);

        const selectResult = await db.selectFrom(tLogs).select({
            severity: tLogs.logSeverity,
        }).executeSelectOne();

        expect(selectResult.severity).toEqual(kLogSeverity.Warning);
    });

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

            // Should not trigger any `mockConnection` query when `'DatabaseError'` is in params.
            await expect(
                failingRunner.executeInsert('insert into logs values (?)', [ 'DatabaseError' ])
            ).rejects.toThrow('Data too long');

            // Should not cascade when inserting into `error_logs` fails.
            await expect(
                failingRunner.executeInsert('insert into error_logs values (?)', [ 'Server' ])
            ).rejects.toThrow('Data too long');

            // Should truncate `log_data` to fit within MariaDB's `TEXT` byte limit.
            await expect(
                failingRunner.executeInsert(
                    'insert into integrations_logs (log_output, row_id) values (?, ?)',
                    [ 'あ'.repeat(30000), 42 ])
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

            await runner.executeSelectManyRows('SELECT 1', []);
            await runner.executeSelectManyRows('SELECT 2', []);
            expect(getQueryLog().map(entry => entry.query)).toEqual([ 'SELECT 2', 'SELECT 1' ]);

            await runner.executeSelectManyRows('SELECT 3', []);
            await runner.executeSelectManyRows('SELECT 4', []);

            const log = getQueryLog();
            expect(log.map(entry => entry.query)).toEqual([ 'SELECT 4', 'SELECT 3', 'SELECT 2' ]);
            expect(log[0].timestamp).toBeInstanceOf(Temporal.Instant);
        } finally {
            (globalThis as any).animeConQueryLog = previousLog;
            vi.unstubAllEnvs();
        }
    });
});
