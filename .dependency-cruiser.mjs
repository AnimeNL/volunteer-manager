// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/** @type {import('dependency-cruiser').IConfiguration} */
const config = {
    forbidden: [
        {
            name: 'no-circular',
            severity: 'error',
            comment: 'Disallow circular dependencies between modules.',
            from: {},
            to: {
                circular: true,
            },
        },
        {
            name: 'no-auth-deep-imports',
            severity: 'error',
            comment: 'Import @lib/auth through its public barrels (index, access, actions).',
            from: {
                pathNot: ['^app/lib/auth/', '^app/lib/test/', '\\.test\\.tsx?$'],
            },
            to: {
                path: '^app/lib/auth/',
                // `User.ts` is allowed as a leaf type-only import to avoid circular dependencies
                // from `@lib/cache` and `@lib/ErrorLog` through `@lib/auth/index.ts`.
                pathNot: '^app/lib/auth/(index|User|access/index|actions/index)\\.ts$',
            },
        },
        {
            name: 'no-log-deep-imports',
            severity: 'error',
            comment: 'Import @lib/log through its public barrel (app/lib/log/index.ts).',
            from: {
                pathNot: [ '^app/lib/log/', '^app/lib/test/', '\\.test\\.tsx?$' ],
            },
            to: {
                path: '^app/lib/log/',
                pathNot: '^app/lib/log/index\\.ts$',
            },
        },
        {
            name: 'no-schedule-cross-app-imports',
            severity: 'error',
            comment:
                'app/schedule/ may only import @app/LinkProxy, @components, @lib, or app/schedule/.',
            from: {
                path: '^app/schedule/',
            },
            to: {
                path: '^app/',
                pathNot: '^app/(components/|lib/|schedule/|LinkProxy\\.ts$)',
            },
        },
        {
            name: 'no-lib-upward-imports',
            severity: 'error',
            comment:
                'app/lib/ must stay self-contained and not import routes or UI components.',
            from: {
                path: '^app/lib/',
                // TODO: Ratchet this legacy allowlist down to empty as older pre-encapsulation
                // modules move their shared domain logic into `app/lib/`.
                pathNot: [
                    '\\.test\\.tsx?$',
                    '^app/lib/Content\\.tsx$',
                    '^app/lib/ai/Actions\\.ts$',
                    '^app/lib/integrations/smtp/SmtpMessage\\.ts$',
                    '^app/lib/reminders/ReminderPublisher\\.ts$',
                    '^app/lib/scheduler/tasks/(Weeztix|YourTicketProvider)ImportTask\\.ts$',
                    '^app/lib/subscriptions/Driver\\.ts$',
                ],
            },
            to: {
                path: '^app/',
                pathNot: '^app/lib/',
            },
        },
    ],
    options: {
        doNotFollow: {
            path: 'node_modules',
        },
        exclude: {
            path: '^(\\.next|node_modules)/',
        },
        // TypeScript 7.0 lacks the compiler APIs dependency-cruiser requires; remove this
        // (and the @swc/core devDependency) once upgrading to TypeScript 7.1+.
        parser: 'swc',
        tsPreCompilationDeps: false,
        tsConfig: {
            fileName: 'tsconfig.json',
        },
    },
};

export default config;
