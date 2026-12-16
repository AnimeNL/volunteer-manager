// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

/**
 * Returns the 7-character build hash sourced from `process.env.SOURCE_COMMIT` at runtime, or
 * `'dev'` when running outside a deployed container.
 */
export function getBuildHash(): string {
    return process.env.SOURCE_COMMIT?.substring(0, 7) || 'dev';
}
