// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { getStaticContent } from '@lib/Content';

/**
 * Global `tContent` paths for RCS/SMS opt-in, example reminder, and opt-out messages.
 */
export const kRcsContentPaths = {
    'opt-in': [ 'communication', 'rcs', 'opt-in' ],
    'example': [ 'communication', 'rcs', 'example' ],
    'opt-out': [ 'communication', 'rcs', 'opt-out' ],
} as const;

export type RcsStaticMessageKind = keyof typeof kRcsContentPaths;

/**
 * Loads and trims the plain-text markdown body for a global `communication/rcs/*` message entry,
 * returning `undefined` when unconfigured or empty.
 */
export async function readRcsStaticMessage(
    kind: RcsStaticMessageKind): Promise<string | undefined>
{
    const content = await getStaticContent([ ...kRcsContentPaths[kind] ], { disableJsx: true });
    return content?.markdown.trim() || undefined;
}
