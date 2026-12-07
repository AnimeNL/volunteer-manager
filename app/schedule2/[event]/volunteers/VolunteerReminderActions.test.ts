// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { SetRecordErrorLogDeferDelegate } from '@lib/ErrorLog';
import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { updateReminderChannel, updateReminderExpanded } from './VolunteerReminderActions';

const mockReadSettings = vi.fn();
const mockRequireAuth = vi.fn();
const mockRevalidatePath = vi.fn();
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

vi.mock('@lib/Settings', () => ({
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

vi.mock('@lib/UserSettings', () => ({
    writeUserSetting: (...args: unknown[]) => mockWriteUserSetting(...args),
}));

describe('VolunteerReminderActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        SetRecordErrorLogDeferDelegate(() => { /* no-op in tests */ });
        vi.clearAllMocks();

        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': true,
            'schedule-reminders-channel-sms': true,
            'schedule-reminders-channel-whatsapp': true,
        });
        mockRequireAuth.mockResolvedValue({
            event: { id: 10, slug: '2026' },
        });
    });

    it('opts in via email, opts in via SMS when a phone number exists, and opts out cleanly', async () => {
        const emailResult = await updateReminderChannel('2026', 'email');
        expect(emailResult).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', 'email');
        expect(mockRevalidatePath).toHaveBeenCalledWith('/schedule2/2026/schedule');

        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        const smsResult = await updateReminderChannel('2026', 'sms');
        expect(smsResult).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', 'sms');

        mockConnection.expect('selectOneColumnOneRow', () => '+31612345678');
        const whatsappResult = await updateReminderChannel('2026', 'whatsapp');
        expect(whatsappResult).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', 'whatsapp');

        const offResult = await updateReminderChannel('2026', 'off');
        expect(offResult).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', undefined);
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

    it('persists the Reminders card expansion state', async () => {
        const result = await updateReminderExpanded('2026', false);
        expect(result).toEqual({ success: true });
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-expand-reminders', false);
    });
});
