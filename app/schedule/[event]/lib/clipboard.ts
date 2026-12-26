// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Copies `text` to the system clipboard, returning `true` when the write succeeds.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
    try {
        if (typeof navigator === 'undefined' || !navigator.clipboard)
            return false;

        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}
