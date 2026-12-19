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
