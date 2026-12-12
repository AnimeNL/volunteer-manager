// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

/**
 * Parses a decimal route parameter into a safe integer, invoking `notFound()` if invalid.
 */
export function parseIdParam(value: string): number {
    const id = parseInt(value, /* radix= */ 10);
    if (!Number.isSafeInteger(id))
        notFound();

    return id;
}
