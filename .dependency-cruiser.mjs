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
