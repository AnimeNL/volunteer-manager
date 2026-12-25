// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { flushAfter } from '@lib/test/nextMocks';
import { spyOnAuthUser } from '@lib/test/authMock';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { updateReminderChannel } from './VolunteerReminderActions';

const mockGetStaticContent = vi.fn();
const mockReadSetting = vi.fn();
const mockReadSettings = vi.fn();
const mockReadUserSettings = vi.fn();
const mockRequireAuth = vi.fn();
const mockScheduleSms = vi.fn();
const mockWriteUserSetting = vi.fn();
spyOnAuthUser();
spyOnRecordedLogs();

vi.mock('../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireAuth(...args),
}));

vi.mock('@lib/Content', () => ({
    getStaticContent: (...args: unknown[]) => mockGetStaticContent(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

vi.mock('@lib/UserSettings', () => ({
    readUserSettings: (...args: unknown[]) => mockReadUserSettings(...args),
    writeUserSetting: (...args: unknown[]) => mockWriteUserSetting(...args),
}));

vi.mock('@lib/scheduler/tasks/SendSmsTask', () => ({
    SendSmsTask: {
        Schedule: (...args: unknown[]) => mockScheduleSms(...args),
    },
}));

describe('VolunteerReminderActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        vi.clearAllMocks();

        mockGetStaticContent.mockResolvedValue({
            title: 'RCS Opt-in',
            markdown: 'Welcome to AnimeCon SMS reminders!',
        });
        mockReadSetting.mockResolvedValue(18);
        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': true,
            'schedule-reminders-channel-sms': true,
            'schedule-reminders-channel-whatsapp': true,
        });
        mockReadUserSettings.mockResolvedValue({
            'user-schedule-reminder-sms-welcome-time': undefined,
        });
        mockRequireAuth.mockResolvedValue({
            event: { id: 10, slug: '2026' },
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('throttles SMS welcome messages to at most once every 10 minutes', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-06-05T12:00:00Z'));

        const firstTimestamp = Date.now();

        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        await updateReminderChannel('2026', 'sms');
        await flushAfter();
        expect(mockScheduleSms).toHaveBeenCalledTimes(1);
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-sms-welcome-time', firstTimestamp);

        // Within 10 minutes: welcome message should be skipped.
        vi.advanceTimersByTime(9 * 60 * 1000);
        mockReadUserSettings.mockResolvedValueOnce({
            'user-schedule-reminder-sms-welcome-time': firstTimestamp,
        });
        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        await updateReminderChannel('2026', 'sms');
        await flushAfter();
        expect(mockScheduleSms).toHaveBeenCalledTimes(1);

        // After 10 minutes: welcome message should be sent again.
        vi.advanceTimersByTime(60 * 1000);
        mockReadUserSettings.mockResolvedValueOnce({
            'user-schedule-reminder-sms-welcome-time': firstTimestamp,
        });
        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        await updateReminderChannel('2026', 'sms');
        await flushAfter();
        expect(mockScheduleSms).toHaveBeenCalledTimes(2);
    });
});
