// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { SendEmailTask } from './SendEmailTask';
import { SendSmsTask } from './SendSmsTask';
import { SendWhatsappTask } from './SendWhatsappTask';
import { TaskContext } from '../TaskContext';

const mockCreateSmtpClient = vi.fn();
const mockCreateTwilioClient = vi.fn();
const mockReadSetting = vi.fn();
const mockReadSettings = vi.fn();
const mockReadUserSettings = vi.fn();

vi.mock('@lib/integrations/smtp', () => ({
    createSmtpClient: (...args: unknown[]) => mockCreateSmtpClient(...args),
}));

vi.mock('@lib/integrations/twilio', () => ({
    createTwilioClient: (...args: unknown[]) => mockCreateTwilioClient(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

vi.mock('@lib/UserSettings', () => ({
    readUserSettings: (...args: unknown[]) => mockReadUserSettings(...args),
}));

describe('Dry-run delivery guard in messaging tasks', () => {
    const mockSendMessage = vi.fn();
    const mockSendSmsMessage = vi.fn();
    const mockSendWhatsappMessage = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        mockReadSetting.mockResolvedValue(1);
        mockSendMessage.mockResolvedValue({ messageId: 'msg-1' });
        mockSendSmsMessage.mockResolvedValue(true);
        mockSendWhatsappMessage.mockResolvedValue(true);

        mockCreateSmtpClient.mockResolvedValue({
            createMessage: () => ({
                setTo: function() { return this; },
                setSubject: function() { return this; },
                asyncSetMarkdown: async function() { return this; },
            }),
            sendMessage: (...args: unknown[]) => mockSendMessage(...args),
        });

        mockCreateTwilioClient.mockResolvedValue({
            sendSmsMessage: (...args: unknown[]) => mockSendSmsMessage(...args),
            sendWhatsappMessage: (...args: unknown[]) => mockSendWhatsappMessage(...args),
        });
    });

    it('bails out without sending for non-participants when enforceDryRun is set', async () => {
        mockReadSettings.mockResolvedValue({ 'schedule-dry-run-enabled': true });
        mockReadUserSettings.mockResolvedValue({ 'user-schedule-dry-run-participant': false });

        const emailContext = TaskContext.forEphemeralTask('SendEmailTask', {});
        expect(await new SendEmailTask(emailContext).execute({
            sender: 'AnimeCon',
            message: { to: 'alice@example.com', subject: 'Test', markdown: 'Hello' },
            attribution: { sourceUserId: 1, targetUserId: 42 },
            enforceDryRun: true,
        })).toBe(true);
        expect(mockCreateSmtpClient).not.toHaveBeenCalled();

        const smsContext = TaskContext.forEphemeralTask('SendSmsTask', {});
        expect(await new SendSmsTask(smsContext).execute({
            to: '+31600000000',
            message: 'Shift starts soon',
            attribution: { sourceUserId: 1, targetUserId: 42 },
            enforceDryRun: true,
        })).toBe(true);
        expect(mockCreateTwilioClient).not.toHaveBeenCalled();

        const waContext = TaskContext.forEphemeralTask('SendWhatsappTask', {});
        expect(await new SendWhatsappTask(waContext).execute({
            to: '+31600000000',
            contentSid: 'HX123',
            contentVariables: { '1': 'Shift' },
            attribution: { sourceUserId: 1, targetUserId: 42 },
            enforceDryRun: true,
        })).toBe(true);
        expect(mockCreateTwilioClient).not.toHaveBeenCalled();
    });

    it('delivers normally to dry-run participants and to tasks without enforceDryRun', async () => {
        mockReadSettings.mockResolvedValue({ 'schedule-dry-run-enabled': true });
        mockReadUserSettings.mockResolvedValue({ 'user-schedule-dry-run-participant': true });

        const participantEmail = TaskContext.forEphemeralTask('SendEmailTask', {});
        expect(await new SendEmailTask(participantEmail).execute({
            sender: 'AnimeCon',
            message: { to: 'bob@example.com', subject: 'Test', markdown: 'Hello' },
            attribution: { sourceUserId: 1, targetUserId: 7 },
            enforceDryRun: true,
        })).toBe(true);
        expect(mockSendMessage).toHaveBeenCalledTimes(1);

        // Tasks without enforceDryRun (e.g. password reset, registration) still deliver.
        mockReadUserSettings.mockResolvedValue({ 'user-schedule-dry-run-participant': false });
        const transactionalEmail = TaskContext.forEphemeralTask('SendEmailTask', {});
        expect(await new SendEmailTask(transactionalEmail).execute({
            sender: 'AnimeCon',
            message: { to: 'carol@example.com', subject: 'Reset', markdown: 'Reset link' },
            attribution: { sourceUserId: 1, targetUserId: 99 },
        })).toBe(true);
        expect(mockSendMessage).toHaveBeenCalledTimes(2);
    });
});
