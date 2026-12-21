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
            name: 'no-cache-deep-imports',
            severity: 'error',
            comment: 'Import @lib/cache through its public barrel (app/lib/cache/index.ts).',
            from: {
                // `EventStateCacheEntry.ts` type-imports `CachedEvent` from `@lib/cache/Types`
                // directly to avoid a circular dependency with `CacheDescriptors.ts`.
                pathNot: [
                    '^app/lib/cache/',
                    '^app/lib/test/',
                    '\\.test\\.tsx?$',
                    '^app/lib/event/EventStateCacheEntry\\.ts$',
                ],
            },
            to: {
                path: '^app/lib/cache/',
                pathNot: '^app/lib/cache/index\\.ts$',
            },
        },
        {
            name: 'no-event-deep-imports',
            severity: 'error',
            comment: 'Import @lib/event through its public barrel (app/lib/event/index.ts).',
            from: {
                // `CacheDescriptors.ts` type-imports `EventStateCacheEntry` directly so `@lib/event`
                // does not leak its internal cache container or introduce a barrel cycle.
                pathNot: [
                    '^app/lib/event/',
                    '^app/lib/test/',
                    '\\.test\\.tsx?$',
                    '^app/lib/cache/CacheDescriptors\\.ts$',
                ],
            },
            to: {
                path: '^app/lib/event/',
                pathNot: '^app/lib/event/index\\.ts$',
            },
        },
        {
            name: 'no-subscriptions-deep-imports',
            severity: 'error',
            comment:
                'Import @lib/subscriptions through its public barrel (app/lib/subscriptions/index.ts).',
            from: {
                pathNot: [ '^app/lib/subscriptions/', '^app/lib/test/', '\\.test\\.tsx?$' ],
            },
            to: {
                path: '^app/lib/subscriptions/',
                pathNot: '^app/lib/subscriptions/index\\.ts$',
            },
        },
        {
            name: 'no-tickets-deep-imports',
            severity: 'error',
            comment: 'Import @lib/tickets through its public barrel (app/lib/tickets/index.ts).',
            from: {
                pathNot: [ '^app/lib/tickets/', '^app/lib/test/', '\\.test\\.tsx?$' ],
            },
            to: {
                path: '^app/lib/tickets/',
                pathNot: '^app/lib/tickets/index\\.ts$',
            },
        },
        {
            name: 'no-map-deep-imports',
            severity: 'error',
            comment: 'Import @lib/map through its public barrel (app/lib/map/index.ts).',
            from: {
                pathNot: [ '^app/lib/map/', '^app/lib/test/', '\\.test\\.tsx?$' ],
            },
            to: {
                path: '^app/lib/map/',
                pathNot: '^app/lib/map/index\\.ts$',
            },
        },
        {
            name: 'no-integrations-deep-imports',
            severity: 'error',
            comment:
                'Import @lib/integrations/<service> through its public barrel (or genai/Models for client-safe model metadata).',
            from: {
                // `Settings.ts` type-imports leaf integration types directly to avoid a circular
                // dependency with integration barrels that read settings via `@lib/Settings`.
                pathNot: [
                    '^app/lib/integrations/',
                    '^app/lib/test/',
                    '\\.test\\.tsx?$',
                    '^app/lib/Settings\\.ts$',
                ],
            },
            to: {
                path: '^app/lib/integrations/[^/]+/',
                // `genai/Models.ts` is the client-safe model catalog alongside `server-only`
                // `genai/index.ts`.
                pathNot: '^app/lib/integrations/([^/]+/index|genai/Models)\\.ts$',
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
                    '^app/lib/scheduler/tasks/(Weeztix|YourTicketProvider)ImportTask\\.ts$',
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
