// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { SetRecordErrorLogDeferDelegate } from '@lib/ErrorLog';
import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { updateReminderChannel } from './VolunteerReminderActions';

const mockGetStaticContent = vi.fn();
const mockReadSetting = vi.fn();
const mockReadSettings = vi.fn();
const mockReadUserSettings = vi.fn();
const mockRecordLog = vi.fn();
const mockRequireAuth = vi.fn();
const mockRevalidatePath = vi.fn();
const mockScheduleSms = vi.fn();
const mockWriteUserSetting = vi.fn();

vi.mock('next/cache', () => ({
    revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock('next/headers', () => ({
    headers: async () => new Headers(),
}));

vi.mock('@lib/auth', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/auth')>();
    const context = buildAuthenticationContext({
        user: {
            id: 42,
            firstName: 'Sara',
            lastName: 'Visser',
            name: 'Sara Visser',
            nameOrFirstName: 'Sara',
            username: 'sara@animecon.nl',
        },
    });

    return {
        ...actual,
        getAuthenticationContext: async () => context,
    };
});

vi.mock('../lib/access', () => ({
    requireScheduleActionAccess: (...args: unknown[]) => mockRequireAuth(...args),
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

vi.mock('@lib/log', () => ({
    LogBuilder: {
        for: (type: string) => {
            const entry: Record<string, unknown> = { type };
            const builder = {
                withInitiatorUser: (user: unknown) => {
                    entry.initiatorUser = user;
                    return builder;
                },
                withAffectedUser: (user: unknown) => {
                    entry.affectedUser = user;
                    return builder;
                },
                record: (params: unknown) => {
                    mockRecordLog({ ...entry, params });
                },
            };
            return builder;
        },
    },
}));

vi.mock('@lib/scheduler/tasks/SendSmsTask', () => ({
    SendSmsTask: {
        Schedule: (...args: unknown[]) => mockScheduleSms(...args),
    },
}));

describe('VolunteerReminderActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        SetRecordErrorLogDeferDelegate(() => { /* no-op in tests */ });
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

    it('opts in via email, SMS, and WhatsApp, and opts out cleanly', async () => {
        const emailResult = await updateReminderChannel('2026', 'email');
        expect(emailResult).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', 'email');
        expect(mockRevalidatePath).toHaveBeenCalledWith('/schedule2/2026/schedule');
        expect(mockScheduleSms).not.toHaveBeenCalled();
        expect(mockRecordLog).toHaveBeenCalledWith(expect.objectContaining({
            type: 'ReminderOptIn',
            params: { channel: 'email', recipient: 'sara@animecon.nl' },
        }));

        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        const smsResult = await updateReminderChannel('2026', 'sms');
        expect(smsResult).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', 'sms');
        expect(mockScheduleSms).toHaveBeenCalledTimes(1);
        expect(mockScheduleSms).toHaveBeenCalledWith({
            to: '+31612345678',
            message: 'Welcome to AnimeCon SMS reminders!',
            attribution: {
                sourceUserId: 18,
                targetUserId: 42,
            },
        });
        expect(mockRecordLog).toHaveBeenCalledWith(expect.objectContaining({
            type: 'ReminderOptIn',
            params: { channel: 'sms', recipient: '+31612345678' },
        }));

        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        const whatsappResult = await updateReminderChannel('2026', 'whatsapp');
        expect(whatsappResult).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', 'whatsapp');
        expect(mockScheduleSms).toHaveBeenCalledTimes(1);
        expect(mockRecordLog).toHaveBeenCalledWith(expect.objectContaining({
            type: 'ReminderOptIn',
            params: { channel: 'whatsapp', recipient: '+31612345678' },
        }));

        mockReadUserSettings.mockResolvedValueOnce({
            'user-schedule-reminder-channel': 'whatsapp',
        });
        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        const offResult = await updateReminderChannel('2026', 'off');
        expect(offResult).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', undefined);
        expect(mockScheduleSms).toHaveBeenCalledTimes(1);
        expect(mockRecordLog).toHaveBeenCalledWith(expect.objectContaining({
            type: 'ReminderOptOut',
            params: { channel: 'whatsapp', recipient: '+31612345678', suffix: '' },
        }));
        expect(mockRecordLog).toHaveBeenCalledTimes(4);
    });

    it('logs email opt-out and skips logging when already opted out', async () => {
        mockReadUserSettings.mockResolvedValueOnce({
            'user-schedule-reminder-channel': 'email',
        });
        const emailOffResult = await updateReminderChannel('2026', 'off');
        expect(emailOffResult).toEqual({ success: true });
        expect(mockRecordLog).toHaveBeenCalledWith(expect.objectContaining({
            type: 'ReminderOptOut',
            params: { channel: 'email', recipient: 'sara@animecon.nl', suffix: '' },
        }));

        mockReadUserSettings.mockResolvedValueOnce({
            'user-schedule-reminder-channel': undefined,
        });
        const alreadyOffResult = await updateReminderChannel('2026', 'off');
        expect(alreadyOffResult).toEqual({ success: true });
        expect(mockRecordLog).toHaveBeenCalledTimes(1);
    });

    it('throttles SMS welcome messages to at most once every 10 minutes', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-06-05T12:00:00Z'));

        const firstTimestamp = Date.now();

        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        await updateReminderChannel('2026', 'sms');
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
        expect(mockScheduleSms).toHaveBeenCalledTimes(1);

        // After 10 minutes: welcome message should be sent again.
        vi.advanceTimersByTime(60 * 1000);
        mockReadUserSettings.mockResolvedValueOnce({
            'user-schedule-reminder-sms-welcome-time': firstTimestamp,
        });
        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        await updateReminderChannel('2026', 'sms');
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

    it('rejects SMS opt-in when no phone number is on file and rejects when disabled', async () => {
        mockConnection.expect('selectOneColumnOneRow', () => null);
        const missingPhone = await updateReminderChannel('2026', 'sms');
        expect(missingPhone).toEqual({
            success: false,
            error: 'Add a phone number to your profile to enable SMS reminders.',
        });
        expect(mockWriteUserSetting).not.toHaveBeenCalled();

        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': false,
            'schedule-reminders-channel-sms': false,
        });
        const disabled = await updateReminderChannel('2026', 'email');
        expect(disabled).toEqual({
            success: false,
            error: 'Reminders are currently disabled.',
        });
        expect(mockWriteUserSetting).not.toHaveBeenCalled();

        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': false,
            'schedule-reminders-channel-sms': true,
        });
        const emailDisabled = await updateReminderChannel('2026', 'email');
        expect(emailDisabled).toEqual({
            success: false,
            error: 'E-mail reminders are currently disabled.',
        });

        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': true,
            'schedule-reminders-channel-sms': false,
            'schedule-reminders-channel-whatsapp': false,
        });
        const smsDisabled = await updateReminderChannel('2026', 'sms');
        expect(smsDisabled).toEqual({
            success: false,
            error: 'SMS reminders are currently disabled.',
        });

        const whatsappDisabled = await updateReminderChannel('2026', 'whatsapp');
        expect(whatsappDisabled).toEqual({
            success: false,
            error: 'WhatsApp reminders are currently disabled.',
        });
        expect(mockWriteUserSetting).not.toHaveBeenCalled();
    });
});
