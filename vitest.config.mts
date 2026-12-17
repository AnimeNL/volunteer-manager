// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { defineConfig } from 'vitest/config';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';

const hasTimelinePackage = existsSync(
    join(process.cwd(), 'node_modules/@AnimeNL/volunteer-manager-timeline/package.json'));

async function attemptToExtractMuiLicenseFromEnvFiles() {
    for (const filename of [ '.env.production', '.env.development', '.env' ]) {
        try {
            const contents = await fs.readFile(filename, 'utf-8');
            const match = contents.match(/^NEXT_PUBLIC_MUI_LICENSE_KEY="(.*)"$/m);
            if (match)
                return match[1].trim();

        } catch { /* proceed with the next file */ }
    }

    return undefined;
}

export default defineConfig({
    plugins: [ react() ],
    resolve: {
        alias: hasTimelinePackage ? undefined : {
            '@AnimeNL/volunteer-manager-timeline/dist/volunteer-manager-timeline.css':
                join(process.cwd(), 'app/components/proxy/volunteer-manager-timeline.css'),
            '@AnimeNL/volunteer-manager-timeline':
                join(process.cwd(), 'app/components/proxy/volunteer-manager-timeline.tsx'),
        },
        tsconfigPaths: true,
    },
    test: {
        deps: {
            optimizer: {
                client: {
                    enabled: true,
                    include: [
                        '@mui/material',
                        '@mui/x-data-grid-premium',
                        '@mui/x-date-pickers',
                        '@testing-library/react',
                        'nuqs/adapters/testing',
                        'react-hook-form-mui',
                    ],
                },
                ssr: {
                    enabled: true,
                    include: [
                        'ts-sql-query/Table',
                        'ts-sql-query/connections/MariaDBConnection',
                        'ts-sql-query/queryRunners/InterceptorQueryRunner',
                        'ts-sql-query/queryRunners/MariaDBPoolQueryRunner',
                        'ts-sql-query/queryRunners/MockQueryRunner',
                        'zod/v4',
                    ],
                },
            },
        },
        env: {
            APP_ENCRYPTED_COLUMN_KEYS_ANPLAN: '1:kP3#mN9!vR7@xL4$wQ2^zT6&bH8*cJ5%',
            APP_ENCRYPTED_COLUMN_KEYS_DUTY_BOOK: '1:dB8@kL3#mP6!vR2$wQ9^xT4&zN7*cF5%',
            APP_ENCRYPTED_COLUMN_KEYS_HOTELS: '1:hT5@kR9#pN2!vL7$wQ4^xM8&bJ3*cF6%',
            APP_ENCRYPTED_COLUMN_KEYS_OUTBOX: '1:oX7@mK3#vP9!rN2$wQ5^zT8&bH4*cL6%',
            APP_ENCRYPTED_COLUMN_KEYS_REFUNDS: '1:nQ7!xP2@mR9#vL5$wK3^zT8&bH4*cJ6%',
            APP_ENCRYPTED_COLUMN_KEYS_SECRETS: '1:sW4@pM8#kR2!xL6$vQ9^zT3&bH5*cJ7%',
            APP_ENCRYPTED_COLUMN_KEYS_TRAININGS: '1:tR4!kN8@pL2#mQ6$wV9^xH3&bJ5*cF7%',
            APP_ENCRYPTED_COLUMN_KEYS_VOLUNTEERS: '1:vL6!pQ9@mR3#kN7$wT2^xH5&bJ8*cD4%',
            APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX: '1:rV9!mQ4@xL2#pN8$wK5^zT1&bH7*cJ3%',
            APP_SEALED_TOKEN_KEYS_PASSWORD_RESET: 'kf205;e8.F*=AS9ItS(aQ$s;z&PM>6u?',
            APP_SEALED_TOKEN_KEYS_REGISTRATION: 'fK&K4dK6zd7<&AXz$yi>}5Z=uoqbkfFR',
            APP_SEALED_TOKEN_KEYS_SESSION: '3P72PZv>)v42[GUS%(st[%<(o.^f58Vy',
            APP_SMTP_HOST: 'mail.example.com',
            APP_SMTP_PORT: '587',
            APP_SMTP_USERNAME: 'user@example.com',
            APP_SMTP_PASSWORD: 'password',

            // Used for the <DataTable> tests, which rely on MUI X DataGrid Premium:
            MUI_X_TELEMETRY_DISABLED: 'true',
            NEXT_PUBLIC_MUI_LICENSE_KEY: await attemptToExtractMuiLicenseFromEnvFiles(),

            // TODO: Remove this once Next.js auth interrupts are stable.
            __NEXT_EXPERIMENTAL_AUTH_INTERRUPTS: 'true',
        },
        exclude: [
            '**/e2e/**',
            '**/node_modules/**',
        ],
        globals: true,
        maxWorkers: Math.min(16, Math.max(1, os.availableParallelism() - 1)),
        projects: [
            {
                extends: true,
                test: {
                    name: 'node',
                    environment: 'node',
                    include: [ '**/*.test.ts' ],
                },
            },
            {
                extends: true,
                test: {
                    name: 'jsdom',
                    environment: 'jsdom',
                    include: [ '**/*.test.tsx' ],
                },
            },
        ],
        setupFiles: [ './vitest.setup.ts' ],
    },
});
