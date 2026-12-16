// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

/**
 * Validates the build-up and tear-down availability data stored in the database.
 */
export const kAvailabilityBuildUpTearDownScheme = z.object({
    buildUpDayBefore: z.string(),
    buildUpOpening: z.string(),
    tearDownClosing: z.string(),
    tearDownDayAfter: z.string(),
});

/**
 * Validates the requested number of volunteer service hours.
 */
export const kServiceHoursProperty = z.union([
    z.literal(12),
    z.literal(16),
    z.literal(20),
    z.literal(24),
]);

/**
 * Validates the requested shift timing window.
 */
export const kServiceTimingProperty = z.enum([ '8-20', '10-0', '14-3' ]);
