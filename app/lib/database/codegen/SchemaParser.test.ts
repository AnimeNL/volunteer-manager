// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import fs from 'node:fs/promises';
import path from 'node:path';

import { SchemaParser } from './SchemaParser';

const kSampleSchemaYaml = `
name: anime
tables:
- name: users
  type: BASE TABLE
  columns:
  - name: user_id
    type: int(8) unsigned
    nullable: false
    extraDef: auto_increment
  - name: username
    type: varchar(255)
    nullable: true
    default: "NULL"
  - name: activated
    type: tinyint(1)
    nullable: false
    default: "0"
  constraints:
  - name: username
    type: UNIQUE
    columns:
    - username
  - name: PRIMARY
    type: PRIMARY KEY
    columns:
    - user_id
  def: |-
    CREATE TABLE \`users\` (
      \`user_id\` int(8) unsigned NOT NULL AUTO_INCREMENT
    ) ENGINE=InnoDB
- name: hotel_payments
  type: BASE TABLE
  columns:
  - name: event_id
    type: int(8) unsigned
    nullable: false
  - name: payment_name
    type: varchar(64)
    nullable: false
  constraints:
  - name: PRIMARY
    type: PRIMARY KEY
    columns:
    - event_id
    - payment_name
  - name: hotel_payments_event_id
    type: FOREIGN KEY
    columns:
    - event_id
  def: |-
    CREATE TABLE \`hotel_payments\` (
      \`event_id\` int(8) unsigned NOT NULL
    ) ENGINE=InnoDB
relations:
- table: hotel_payments
driver:
  name: mariadb
`.trim();

describe('SchemaParser', () => {
    it('parses tables, columns, primary keys, and DDL definitions', () => {
        const parser = new SchemaParser();
        const tables = parser.parse(kSampleSchemaYaml);

        expect(tables).toHaveLength(2);
        expect(tables[0]).toEqual({
            name: 'users',
            type: 'BASE TABLE',
            primaryKeyColumns: [ 'user_id' ],
            definition: [
                'CREATE TABLE `users` (',
                '  `user_id` int(8) unsigned NOT NULL AUTO_INCREMENT',
                ') ENGINE=InnoDB',
            ].join('\n'),
            columns: [
                {
                    name: 'user_id',
                    type: 'int(8) unsigned',
                    nullable: false,
                    hasDefault: false,
                    autoIncrement: true,
                },
                {
                    name: 'username',
                    type: 'varchar(255)',
                    nullable: true,
                    hasDefault: true,
                    autoIncrement: false,
                },
                {
                    name: 'activated',
                    type: 'tinyint(1)',
                    nullable: false,
                    hasDefault: true,
                    autoIncrement: false,
                },
            ],
        });

        expect(tables[1].name).toBe('hotel_payments');
        expect(tables[1].primaryKeyColumns).toEqual([ 'event_id', 'payment_name' ]);
    });

    it('parses the checked-in ts-sql.scheme.yaml cleanly', async () => {
        const schemaPath = path.join(process.cwd(), 'ts-sql.scheme.yaml');
        const contents = await fs.readFile(schemaPath, 'utf8');
        const tables = new SchemaParser().parse(contents);

        expect(tables.length).toBeGreaterThan(0);
        for (const table of tables) {
            expect(table.columns.length).toBeGreaterThan(0);
            expect(table.definition.startsWith('CREATE TABLE')).toBe(true);
        }
    });

    it('throws on empty or malformed schema YAML', () => {
        const parser = new SchemaParser();
        expect(() => parser.parse('')).toThrow();
        expect(() => parser.parse('name: anime\ntables:\n')).toThrow();
    });
});
