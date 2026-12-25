// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { headers } from 'next/headers';

import Box from '@mui/material/Box';

import { ScheduleErrorCard } from './[event]/components/ScheduleErrorCard';
import { ScheduleTheme } from './[event]/ScheduleTheme';
import { computeM3ColorScheme, resolveThemeColor } from './[event]/lib/m3ColorScheme';
import { readSetting } from '@lib/Settings';

import { kCspNonceHeader } from '@lib/ContentSecurityPolicy';
import { kDefaultThemeColor } from './[event]/Constants';

/**
 * Top-level M3 unauthorized boundary rendered when unauthenticated visitors hit non-event routes
 * under `/schedule/` (such as `/schedule/duty-book/[id]` or `/schedule/help-request/[id]`).
 */
export default async function ScheduleRootUnauthorizedPage() {
    const [ requestHeaders, configuredColor ] = await Promise.all([
        headers(),
        readSetting('theme-color'),
    ]);

    const nonce = requestHeaders.get(kCspNonceHeader) ?? undefined;
    const themeColor = resolveThemeColor(configuredColor ?? kDefaultThemeColor);
    const scheme = computeM3ColorScheme(themeColor);

    return (
        <ScheduleTheme nonce={nonce} scheme={scheme} themeColor={themeColor}>
            <Box sx={{ margin: 'auto', maxWidth: 480, p: 2, width: '100%' }}>
                <ScheduleErrorCard
                    description="You must be signed in to access the volunteer schedule portal."
                    standalone
                    statusCode={401}
                    title="Sign in required" />
            </Box>
        </ScheduleTheme>
    );
}
