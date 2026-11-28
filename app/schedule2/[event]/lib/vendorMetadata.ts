// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { VendorTeam } from '@lib/database/Types';

import { kVendorTeam } from '@lib/database/Types';

/**
 * Full 24-hour natural height (89px day header + 24 * 46px hour rows, plus buffer) so the
 * three-day vendor schedule grid renders without an internal scrollbar.
 */
export const kVendorCalendarHeightPx = 1225;

/**
 * Human-readable titles for each supported vendor team.
 */
export const kVendorTitles: Record<VendorTeam, string> = {
    [kVendorTeam.FirstAid]: 'First Aid',
    [kVendorTeam.Security]: 'Security',
};

/**
 * Validates `team` as a known `VendorTeam` slug, returning `undefined` otherwise.
 */
export function parseVendorTeam(team: string): VendorTeam | undefined {
    if (team === kVendorTeam.FirstAid || team === kVendorTeam.Security)
        return team;

    return undefined;
}
