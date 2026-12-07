// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { useMockConnection } from '@lib/database/ConnectionMock';

const mockGetStaticContent = vi.fn();
const mockReadUserSetting = vi.fn();
const mockWriteUserSetting = vi.fn();
const mockRecordLog = vi.fn();

vi.mock('@lib/Content', () => ({
    getStaticContent: (...args: unknown[]) => mockGetStaticContent(...args),
}));

vi.mock('@lib/UserSettings', () => ({
    readUserSetting: (...args: unknown[]) => mockReadUserSetting(...args),
    writeUserSetting: (...args: unknown[]) => mockWriteUserSetting(...args),
}));

vi.mock('@lib/log', () => ({
    LogBuilder: {
        for: (type: string) => {
            const entry: Record<string, unknown> = { type };
            const builder = {
                withInitiatorUser: (userId: number) => {
                    entry.initiatorUserId = userId;
                    return builder;
                },
                withAffectedUser: (userId: number) => {
                    entry.affectedUserId = userId;
                    return builder;
                },
                withSeverity: (severity: string) => {
                    entry.severity = severity;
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

import {
    handleInboundMessage, isStopMessage, normaliseInboundMessage,
} from './handleInboundMessage';

describe('normaliseInboundMessage', () => {
    it('normalises WhatsApp, SMS, and RCS senders and trims message bodies', () => {
        expect(normaliseInboundMessage(new URLSearchParams({
            From: 'whatsapp:+447427457387',
            Body: '  Thanks!  ',
        }))).toEqual({
            channel: 'whatsapp',
            sender: '+447427457387',
            message: 'Thanks!',
        });

        expect(normaliseInboundMessage(new URLSearchParams({
            From: '+447427457387',
            Body: 'Test 3',
        }))).toEqual({
            channel: 'sms',
            sender: '+447427457387',
            message: 'Test 3',
        });

        expect(normaliseInboundMessage(new URLSearchParams({
            From: 'rcs:+44 7427-457387',
            Body: 'STOP',
        }))).toEqual({
            channel: 'sms',
            sender: '+447427457387',
            message: 'STOP',
        });

        expect(normaliseInboundMessage(new URLSearchParams({
            From: 'WhatsApp: +44 7427 457387',
        }))).toEqual({
            channel: 'whatsapp',
            sender: '+447427457387',
            message: '',
        });
    });

    it('returns undefined when From is missing or empty', () => {
        expect(normaliseInboundMessage(new URLSearchParams({ Body: 'STOP' }))).toBeUndefined();
        expect(normaliseInboundMessage(new URLSearchParams({ From: '   ' }))).toBeUndefined();
        expect(normaliseInboundMessage(new URLSearchParams({ From: 'whatsapp:  ' }))).toBeUndefined();
    });
});

describe('isStopMessage', () => {
    it('matches messages equal to or starting with "stop" case-insensitively', () => {
        expect(isStopMessage('stop')).toBe(true);
        expect(isStopMessage('STOP')).toBe(true);
        expect(isStopMessage('Stop')).toBe(true);
        expect(isStopMessage('stop please')).toBe(true);
        expect(isStopMessage('STOP!')).toBe(true);
        expect(isStopMessage('stop. no more messages')).toBe(true);
    });

    it('does not match unrelated messages or words that merely begin with "stop"', () => {
        expect(isStopMessage('')).toBe(false);
        expect(isStopMessage('Thanks!')).toBe(false);
        expect(isStopMessage('Please stop')).toBe(false);
        expect(isStopMessage('stopping by the desk')).toBe(false);
        expect(isStopMessage('stopwatch')).toBe(false);
    });
});

describe('handleInboundMessage', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        vi.clearAllMocks();
        mockGetStaticContent.mockResolvedValue({
            title: 'Opt-out confirmation',
            markdown: '  You have been unsubscribed from SMS and RCS messages.  ',
        });
    });

    it('removes SMS subscriptions and SMS reminders when receiving STOP over SMS', async () => {
        let updateQuery = '';
        let deleteQuery = '';

        mockConnection.expect('selectOneColumnManyRows', (_query, params) => {
            expect(params).toContain('+447427457387');
            return [ 42 ];
        });
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectManyRows', () => [
            { userId: 42, type: 'Incident' },
            { userId: 42, type: 'Help' },
        ]);
        mockConnection.expect('update', query => {
            updateQuery = query;
            return 2;
        });
        mockConnection.expect('delete', query => {
            deleteQuery = query;
            return 1;
        });
        mockConnection.expect('commit');

        mockReadUserSetting.mockResolvedValue('sms');

        const reply = await handleInboundMessage(new URLSearchParams({
            From: '+447427457387',
            Body: '  STOP please ',
        }));

        expect(reply).toBe('You have been unsubscribed from SMS and RCS messages.');
        expect(updateQuery).toContain('subscription_channel_sms');
        expect(deleteQuery).toContain('delete from subscriptions');
        expect(mockReadUserSetting).toHaveBeenCalledWith(42, 'user-schedule-reminder-channel');
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', undefined);
        expect(mockRecordLog).toHaveBeenCalledWith({
            type: 'UpdateAccountSubscriptions',
            initiatorUserId: 42,
            affectedUserId: 42,
            severity: 'Warning',
            params: {
                added: [],
                updated: [],
                removed: [
                    'Incident (sms)',
                    'Help (sms)',
                    'Schedule reminders (sms)',
                ],
            },
        });
        expect(mockGetStaticContent).toHaveBeenCalledWith(
            [ 'communication', 'rcs', 'opt-out' ], { disableJsx: true });
        expect(mockRecordLog).toHaveBeenCalledWith({
            type: 'ReminderOptOut',
            initiatorUserId: 42,
            affectedUserId: 42,
            params: {
                channel: 'sms',
                recipient: '+447427457387',
            },
        });
    });

    it('skips the opt-out confirmation when the content template is missing or empty', async () => {
        mockConnection.expect('selectOneColumnManyRows', () => [ 42 ]);
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectManyRows', () => []);
        mockConnection.expect('commit');

        mockReadUserSetting.mockResolvedValue('sms');
        mockGetStaticContent.mockResolvedValue(undefined);

        const reply = await handleInboundMessage(new URLSearchParams({
            From: 'rcs:+447427457387',
            Body: 'STOP',
        }));

        expect(reply).toBeUndefined();
        expect(mockWriteUserSetting).toHaveBeenCalledWith(
            42, 'user-schedule-reminder-channel', undefined);
        expect(mockGetStaticContent).toHaveBeenCalledWith(
            [ 'communication', 'rcs', 'opt-out' ], { disableJsx: true });
        expect(mockRecordLog).toHaveBeenCalledTimes(1);
        expect(mockRecordLog).not.toHaveBeenCalledWith(
            expect.objectContaining({ type: 'ReminderOptOut' }));
    });

    it('preserves email reminders when receiving STOP over SMS', async () => {
        mockConnection.expect('selectOneColumnManyRows', () => [ 42 ]);
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectManyRows', () => []);
        mockConnection.expect('commit');

        mockReadUserSetting.mockResolvedValue('email');

        const reply = await handleInboundMessage(new URLSearchParams({
            From: 'rcs:+447427457387',
            Body: 'stop',
        }));

        expect(reply).toBeUndefined();
        expect(mockReadUserSetting).toHaveBeenCalledWith(42, 'user-schedule-reminder-channel');
        expect(mockWriteUserSetting).not.toHaveBeenCalled();
        expect(mockRecordLog).not.toHaveBeenCalled();
        expect(mockGetStaticContent).not.toHaveBeenCalled();
    });

    it('removes only WhatsApp subscriptions and leaves SMS reminders untouched on WhatsApp STOP', async () => {
        let updateQuery = '';

        mockConnection.expect('selectOneColumnManyRows', (_query, params) => {
            expect(params).toContain('+447427457387');
            return [ 7 ];
        });
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectManyRows', () => [
            { userId: 7, type: 'Registration' },
        ]);
        mockConnection.expect('update', query => {
            updateQuery = query;
            return 1;
        });
        mockConnection.expect('delete', () => 1);
        mockConnection.expect('commit');

        const reply = await handleInboundMessage(new URLSearchParams({
            From: 'whatsapp:+447427457387',
            Body: 'Stop',
        }));

        expect(reply).toBeUndefined();
        expect(updateQuery).toContain('subscription_channel_whatsapp');
        expect(mockReadUserSetting).not.toHaveBeenCalled();
        expect(mockWriteUserSetting).not.toHaveBeenCalled();
        expect(mockRecordLog).toHaveBeenCalledWith({
            type: 'UpdateAccountSubscriptions',
            initiatorUserId: 7,
            affectedUserId: 7,
            severity: 'Warning',
            params: {
                added: [],
                updated: [],
                removed: [ 'Registration (whatsapp)' ],
            },
        });
        expect(mockGetStaticContent).not.toHaveBeenCalled();
    });

    it('does nothing for unknown senders or non-STOP messages', async () => {
        mockConnection.expect('selectOneColumnManyRows', () => []);

        const stopReply = await handleInboundMessage(new URLSearchParams({
            From: '+447427457387',
            Body: 'STOP',
        }));

        expect(stopReply).toBeUndefined();
        expect(mockReadUserSetting).not.toHaveBeenCalled();
        expect(mockWriteUserSetting).not.toHaveBeenCalled();
        expect(mockRecordLog).not.toHaveBeenCalled();

        // Non-STOP messages should not issue any database queries at all.
        const messageReply = await handleInboundMessage(new URLSearchParams({
            From: 'whatsapp:+447427457387',
            Body: 'Thanks!',
        }));
        expect(messageReply).toBeUndefined();
    });
});
