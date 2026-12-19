// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { mockAfter } from '@lib/test/nextMocks';
import { spyOnAuthUser } from '@lib/test/authMock';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { updateReminderChannel } from './VolunteerReminderActions';

async function flushAfter() {
    for (const [ fn ] of mockAfter.mock.calls.splice(0))
        await fn();
}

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

    it('succeeds without scheduling a welcome SMS when communication/rcs/opt-in is missing',
        async () =>
    {
        mockGetStaticContent.mockResolvedValueOnce(undefined);
        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');

        const result = await updateReminderChannel('2026', 'sms');
        expect(result).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', 'sms');
        expect(mockWriteUserSetting).not.toHaveBeenCalledWith(
            42, 'user-schedule-reminder-sms-welcome-time', expect.anything());
        expect(mockScheduleSms).not.toHaveBeenCalled();
    });

    it('rejects SMS opt-in without a phone number and rejects disabled channels', async () => {
        mockConnection.expect('selectOneColumnOneRow', () => null);
        expect(await updateReminderChannel('2026', 'sms')).toMatchObject({ success: false });
        expect(mockWriteUserSetting).not.toHaveBeenCalled();

        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': false,
            'schedule-reminders-channel-sms': true,
            'schedule-reminders-channel-whatsapp': false,
        });
        expect(await updateReminderChannel('2026', 'email')).toMatchObject({ success: false });
        expect(await updateReminderChannel('2026', 'whatsapp')).toMatchObject({ success: false });

        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': true,
            'schedule-reminders-channel-sms': false,
            'schedule-reminders-channel-whatsapp': false,
        });
        expect(await updateReminderChannel('2026', 'sms')).toMatchObject({ success: false });
        expect(mockWriteUserSetting).not.toHaveBeenCalled();
    });
});
