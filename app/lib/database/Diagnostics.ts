// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { getConnectionPool } from './Connection';
import { getQueryCount } from './ErrorReportingQueryRunner';

export { getQueryLog } from './ErrorReportingQueryRunner';

/**
 * Snapshot of current MariaDB connection pool and query statistics.
 */
interface DatabaseStats {
    /**
     * Number of connections currently checked out and executing queries.
     */
    activeConnections: number;

    /**
     * Number of open connections currently idle in the pool.
     */
    idleConnections: number;

    /**
     * Number of queued tasks waiting for a connection from the pool.
     */
    taskQueueSize: number;

    /**
     * Total number of database queries executed since the server started.
     */
    queryCount: number;
}

/**
 * Returns a read-only snapshot of the shared MariaDB connection pool and query counters, or
 * `undefined` when the connection pool has not been initialized yet.
 */
export function getDatabaseStats(): DatabaseStats | undefined {
    const connectionPool = getConnectionPool();
    if (!connectionPool)
        return undefined;

    return {
        activeConnections: connectionPool.activeConnections(),
        idleConnections: connectionPool.idleConnections(),
        taskQueueSize: connectionPool.taskQueueSize(),
        queryCount: getQueryCount(),
    };
}
