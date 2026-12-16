// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { CodeGenerator } from './app/lib/database/codegen/CodeGenerator.ts';
import { readFile } from 'node:fs/promises';
import util from 'node:util';

const exec = util.promisify((await import('node:child_process')).exec);

/**
 * Directory in which the generated database schemes for use with `ts-sql-query` should be stored.
 */
const kOutputDirectory = './app/lib/database/scheme/';

/**
 * Filename in which the YAML-based database scheme should be stored.
 */
const kOutputScheme = './ts-sql.scheme.yaml';

const kFromSchemaOnly = process.argv.includes('--from-schema');

do {
    if (!kFromSchemaOnly) {
        // (1) Determine the version of the `tbls` tool that's installed, and prompt when it's either
        //     missing or too old for our liking.
        try {
            const { stdout } = await exec('tbls version');
            const [ major, minor ] = stdout.trim().split('.').map(v => parseInt(v, 10));

            if (major !== 1 || minor < 68) {
                console.log('The `tbls` tool used in this repository is only supported for version');
                console.log('1.68 and beyond, but stuck to major version 1. Please update this script');
                console.log('to verify everything is still working if necessary.');
                break;
            }
        } catch (_error) {
            console.log('The `tbls` tool does not seem to be installed, or could not be invoked. You');
            console.log('should install it from the following page, and make sure that the command is');
            console.log('available on the global path.');
            console.log('');
            console.log('https://github.com/k1LoW/tbls#install');
            break;
        }

        // (2) Load the database connection information from `.env.production` in the current directory.
        //     This limits use of the command to people with access to the production details indeed.
        const environment = new Map();
        try {
            const environmentFile = await readFile('./.env.production', { encoding: 'utf8' });
            const environmentLines = environmentFile.trimEnd().split(/\r?\n/g);

            for (const line of environmentLines) {
                const [ key, value ] = line.split('=', /* limit= */ 2);
                const normalizedValue = value.replace(/^"|"$/g, '');

                environment.set(key, normalizedValue);
            }
        } catch (error) {
            console.log('Unable to read environment information from the ".env.production" file in');
            console.log('the project root directory:');
            console.error(error);
            break;
        }

        const connection = [
            'mysql://', environment.get('APP_DATABASE_USERNAME'),
            ':', environment.get('APP_DATABASE_PASSWORD'),
            '@', environment.get('APP_DATABASE_SERVER'),
            ':', environment.get('APP_DATABASE_PORT'),
            '/', environment.get('APP_DATABASE_NAME')
        ].join('');

        // (3) Run the `tbls` command to output the format in YAML format. This will write the latest
        //     scheme to a file called "ts-sql.scheme.yaml" where it can live until step (4).
        try {
            const { stdout, stderr }
                = await exec(`tbls out ${connection} -t yaml -o ${kOutputScheme}`);

            if (stdout.length || stderr.length) {
                console.log('Unexpected output from the `tbls` command:');
                console.log('  stdout =', stdout);
                console.log('  stderr =', stderr);
                break;
            }
        } catch (error) {
            console.error(error);
            break;
        }
    }

    // (4) Generate the TypeScript `Table` definitions in `app/lib/database/scheme/`.
    const generator = new CodeGenerator(kOutputScheme, kOutputDirectory);

    // Blob and VARBINARY types will be represented as a Uint8Array, which is compatible with the
    // Buffer that the underlying MariaDB library uses on the transport layer.
    generator.registerTypeAdapter(/^((tiny|medium|long)?blob|varbinary\(\d+\))$/i, {
        type: 'custom',
        typeName: 'Blob',
        valueType: 'Uint8Array<ArrayBuffer>',
        adapter: {
            importPath: '../BlobTypeAdapter',
            name: 'BlobTypeAdapter',
        },
    });

    // DATE columns will be represented as `Temporal.PlainDate` instances.
    generator.registerTypeAdapter(/^date$/i, {
        type: 'customLocalDate',
        typeName: 'date',
        valueType: 'Temporal.PlainDate',
        adapter: {
            importPath: '../TemporalTypeAdapter',
            name: 'TemporalTypeAdapter',
        },
    });

    // DATETIME columns will be represented as `Temporal.ZonedDateTime` instances in UTC.
    generator.registerTypeAdapter(/^datetime$/i, {
        type: 'customLocalDateTime',
        typeName: 'dateTime',
        valueType: 'Temporal.ZonedDateTime',
        adapter: {
            importPath: '../TemporalTypeAdapter',
            name: 'TemporalTypeAdapter',
        },
    });

    // TIME columns will be represented as `Temporal.PlainTime` instances.
    generator.registerTypeAdapter(/^time$/i, {
        type: 'customLocalTime',
        typeName: 'time',
        valueType: 'Temporal.PlainTime',
        adapter: {
            importPath: '../TemporalTypeAdapter',
            name: 'TemporalTypeAdapter',
        },
    });

    // TIMESTAMP columns will be represented as `Temporal.ZonedDateTime` instances in UTC.
    generator.registerTypeAdapter(/^timestamp$/i, {
        type: 'customLocalDateTime',
        typeName: 'timestamp',
        valueType: 'Temporal.ZonedDateTime',
        adapter: {
            importPath: '../TemporalTypeAdapter',
            name: 'TemporalTypeAdapter',
        },
    });

    // TINYINT(1) columns are boolean flags in MariaDB (while wider TINYINT columns remain integers).
    generator.registerType(/^tinyint\(1\)(\s+unsigned)?$/i, 'boolean', {
        tables: [
            'activities',
            'content',
            'displays',
            'duty_book_attachments',
            'email_accounts_permissions',
            'events',
            'events_teams',
            'exports',
            'hotels',
            'logs_format',
            'nardo',
            'permissions',
            'roles',
            'schedule',
            'shifts_categories',
            'subscriptions',
            'teams',
            'teams_roles',
            'trainings',
            'trainings_assignments',
            'trainings_extra',
            'twilio_webhook_calls',
            'users',
            'users_events',
            'users_events_preferences_availability',
            'users_events_preferences_hotel',
            'users_events_preferences_participation',
            'users_events_preferences_refunds',
            'users_events_preferences_training',
            'users_passkeys',
            'vendors',
            'weeztix_orders',
            'your_ticket_provider_purchases',
            'your_ticket_provider_tickets',
        ],
    });

    await generator.generate();

// biome-ignore lint/correctness/noConstantCondition: used for quick bail-out
} while (false);
