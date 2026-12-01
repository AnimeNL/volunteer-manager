// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Returns a promise that resolves after the given number of `ms` milliseconds.
 */
export function milliseconds(ms: number): Promise<void> {
    return new Promise(resolve => {
        setTimeout(resolve, ms);
    });
}

/**
 * Returns a promise that resolves after the given number of `s` seconds.
 */
export function seconds(s: number): Promise<void> {
    return milliseconds(s * 1000);
}
