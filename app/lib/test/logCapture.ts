// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import * as LogRecorder from '@lib/log/LogRecorder';

/**
 * Spies on `LogRecorder.RecordAfterRequestFinished` so tests can assert on real `LogMessage`
 * instances while exercising `LogBuilder` and its Zod payload schemas.
 */
export function spyOnRecordedLogs() {
    return vi.spyOn(LogRecorder, 'RecordAfterRequestFinished');
}
