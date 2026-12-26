// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Default primary theme colour for the schedule portal when the `theme-color` setting is unset.
 */
export const kDefaultThemeColor = '#689f38';

/**
 * Default check-in cadence, in seconds, when `schedule-check-in-rate-seconds` is unset.
 */
export const kDefaultCheckInRateSeconds = /* five minutes= */ 5 * 60;

/**
 * Minimum allowed check-in cadence, in seconds, for automatic schedule refreshes.
 */
export const kMinCheckInRateSeconds = 5;

/**
 * Maximum allowed check-in cadence, in seconds, for automatic schedule refreshes.
 */
export const kMaxCheckInRateSeconds = 900;

/**
 * Default threshold, in hours, without opening the schedule portal before leads are warned ahead
 * of a volunteer's upcoming shift when `schedule-unseen-shift-warning-hours` is unset.
 */
export const kDefaultUnseenShiftWarningHours = 24;

/**
 * Minimum viewport width, in pixels, at which the schedule portal switches to desktop layout.
 */
export const kDesktopBreakpointPx = 840;

/**
 * Width, in pixels, the main menu should occupy on desktop platforms. This is a fixed size, and
 * will be applied no matter the width that will be taken by the content.
 */
export const kDesktopMenuWidthPx = 236;

/**
 * Maximum total width, in pixels, of the desktop schedule portal shell.
 */
export const kDesktopMaxWidthPx = 1280;

/**
 * Outer content sheet corner radius, in pixels, optically concentric with the 12px inner cards.
 */
export const kSheetBorderRadiusPx = 18;

/**
 * Inner card and banner corner radius, in pixels.
 */
export const kCardBorderRadiusPx = 12;

/**
 * Inner corner radius, in pixels, for items inside a segmented `<ScheduleList>`.
 */
export const kSegmentedRowBorderRadiusPx = 4;

/**
 * Corner radius, in pixels, for small (`32px`) squircle icon badges and compact tiles.
 */
export const kIconBadgeSmBorderRadiusPx = 10;

/**
 * Height, in pixels, of the outer title/search pill dock and its paired circular account button.
 */
export const kHeaderBarHeightPx = 38;

/**
 * Full-pill corner radius used by capsules, chips, badges, and rounded progress bars.
 */
export const kPillBorderRadius = 9999;

/**
 * Bottom clearance above the mobile floating navigation pill and safe-area inset.
 */
export const kMobileNavigationClearance = 'calc(76px + env(safe-area-inset-bottom, 0px))';

/**
 * Shared Collapse transition duration, in milliseconds, for expandable schedule rows and cards.
 */
export const kCollapseTimeoutMs = 220;

/**
 * Maps dismissible overview action tiles to their backing user settings.
 */
export const kDismissibleOverviewTileSettings = {
    hotel: 'user-schedule-hide-hotel-tile',
    ticket: 'user-schedule-hide-ticket-tile',
} as const;

/**
 * Analogous Material Design 3 tile accent keys exposed on `theme.palette.m3`.
 */
export const kTileAccentKeys = [
    'tileAccentA',
    'tileAccentB',
    'tileAccentC',
    'tileAccentD',
    'tileAccentE',
    'tileAccentF',
] as const;

/**
 * Union of all analogous Material Design 3 tile accent keys.
 */
export type M3TileAccentKey = (typeof kTileAccentKeys)[number];

/**
 * Subset of Material Design 3 tile accent keys used to tint schedule rows.
 */
export const kScheduleRowAccents = [
    'tileAccentC',
    'tileAccentD',
    'tileAccentE',
    'tileAccentF',
] as const;

/**
 * Union of Material Design 3 tile accent keys supported by tinted schedule rows.
 */
export type ScheduleRowAccent = (typeof kScheduleRowAccents)[number];
