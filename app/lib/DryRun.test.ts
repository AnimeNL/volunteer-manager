// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import {
    readScheduleDryRunState, resolveEffectiveScheduleTime, shouldSkipTaskForDryRun,
} from './DryRun';

const mockReadSettings = vi.fn();
const mockReadUserSettings = vi.fn();

vi.mock('./Settings', () => ({
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

vi.mock('./UserSettings', () => ({
    readUserSettings: (...args: unknown[]) => mockReadUserSettings(...args),
}));

describe('DryRun', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('readScheduleDryRunState', () => {
        it('returns disabled with zero offset even if a stored offset exists', async () => {
            mockReadSettings.mockResolvedValue({
                'schedule-dry-run-enabled': false,
                'schedule-dry-run-time-offset-seconds': 3600,
            });

            expect(await readScheduleDryRunState()).toEqual({
                enabled: false,
                offsetSeconds: 0,
            });
        });

        it('returns enabled with truncated offset when active', async () => {
            mockReadSettings.mockResolvedValue({
                'schedule-dry-run-enabled': true,
                'schedule-dry-run-time-offset-seconds': 7200.9,
            });

            expect(await readScheduleDryRunState()).toEqual({
                enabled: true,
                offsetSeconds: 7200,
            });
        });
    });

    describe('shouldSkipTaskForDryRun', () => {
        it('allows delivery when dry run mode is disabled', async () => {
            mockReadSettings.mockResolvedValue({ 'schedule-dry-run-enabled': false });
            const log = { info: vi.fn() };

            const skipped = await shouldSkipTaskForDryRun(
                { channel: 'e-mail', recipient: 'user@example.com', targetUserId: 42 }, log);

            expect(skipped).toBe(false);
            expect(log.info).not.toHaveBeenCalled();
            expect(mockReadUserSettings).not.toHaveBeenCalled();
        });

        it('allows delivery for participating accounts when dry run mode is enabled', async () => {
            mockReadSettings.mockResolvedValue({ 'schedule-dry-run-enabled': true });
            mockReadUserSettings.mockResolvedValue({ 'user-schedule-dry-run-participant': true });
            const log = { info: vi.fn() };

            const skipped = await shouldSkipTaskForDryRun(
                { channel: 'SMS', recipient: '+31600000000', targetUserId: 42 }, log);

            expect(skipped).toBe(false);
            expect(log.info).not.toHaveBeenCalled();
        });

        it('skips and logs for non-participants and unattributed recipients', async () => {
            mockReadSettings.mockResolvedValue({ 'schedule-dry-run-enabled': true });
            mockReadUserSettings.mockResolvedValue({ 'user-schedule-dry-run-participant': false });
            const log = { info: vi.fn() };

            expect(await shouldSkipTaskForDryRun(
                { channel: 'e-mail', recipient: 'alice@example.com', targetUserId: 42 }, log))
                .toBe(true);
            expect(log.info).toHaveBeenCalledWith(expect.stringContaining('user #42'));

            expect(await shouldSkipTaskForDryRun(
                { channel: 'e-mail', recipient: 'anon@example.com' }, log)).toBe(true);
            expect(log.info).toHaveBeenCalledWith(expect.stringContaining('anon@example.com'));
        });
    });

    describe('resolveEffectiveScheduleTime', () => {
        const wallClockNow = Temporal.ZonedDateTime.from('2026-06-01T10:00:00Z[UTC]');

        it('uses wall clock when neither dry run nor user override is active', () => {
            const result = resolveEffectiveScheduleTime({
                dryRun: { enabled: false, offsetSeconds: 0 },
                timeZone: 'Europe/Amsterdam',
                wallClockNow,
            });

            expect(result.timeOffsetSource).toBe('none');
            expect(result.globalDryRunTime).toBeUndefined();
            expect(result.currentTime.epochMilliseconds).toBe(wallClockNow.epochMilliseconds);
            expect(result.currentTime.timeZoneId).toBe('Europe/Amsterdam');
        });

        it('applies global dry-run offset when enabled without a user override', () => {
            const result = resolveEffectiveScheduleTime({
                dryRun: { enabled: true, offsetSeconds: 3600 },
                timeZone: 'UTC',
                wallClockNow,
            });

            expect(result.timeOffsetSource).toBe('dry-run');
            expect(result.currentTime.toString()).toBe('2026-06-01T11:00:00+00:00[UTC]');
            expect(result.globalDryRunTime?.toString()).toBe('2026-06-01T11:00:00+00:00[UTC]');
        });

        it('prefers per-user override over global dry-run offset while exposing both', () => {
            const result = resolveEffectiveScheduleTime({
                dryRun: { enabled: true, offsetSeconds: 3600 },
                timeZone: 'UTC',
                userOffsetSeconds: 7200,
                wallClockNow,
            });

            expect(result.timeOffsetSource).toBe('user');
            expect(result.currentTime.toString()).toBe('2026-06-01T12:00:00+00:00[UTC]');
            expect(result.globalDryRunTime?.toString()).toBe('2026-06-01T11:00:00+00:00[UTC]');
        });
    });
});
