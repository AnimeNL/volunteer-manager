// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Pool } from 'mariadb';
import { MariaDBPoolQueryRunner } from 'ts-sql-query/queryRunners/MariaDBPoolQueryRunner';
import { createPool } from 'mariadb';

import type { E2eDatabaseConfig } from './DatabaseSchema';
import { DBConnection } from '@lib/database/Connection';
import { getE2eDatabaseConfig } from './DatabaseSchema';

/**
 * Helper encapsulating a pooled `DBConnection` to the E2E database for typed seeding and
 * assertions using `ts-sql-query` table definitions.
 */
export class E2eDatabase {
    readonly #pool: Pool;
    readonly #config: E2eDatabaseConfig;

    constructor() {
        this.#config = getE2eDatabaseConfig();
        this.#pool = createPool({
            host: this.#config.host,
            port: this.#config.port,
            user: this.#config.user,
            password: this.#config.password,
            database: this.#config.database,
            connectionLimit: 4,
            dateStrings: true,
            timezone: 'Z',
        });
    }

    /**
     * Returns a typed `DBConnection` backed by the E2E MariaDB pool.
     */
    get connection(): DBConnection {
        return new DBConnection(new MariaDBPoolQueryRunner(this.#pool));
    }

    /**
     * Closes the underlying connection pool.
     */
    async close(): Promise<void> {
        await this.#pool.end();
    }
}
