// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { ReminderPublisher } from './ReminderPublisher';
import { useMockConnection } from '@lib/database/ConnectionMock';

const mockReadSetting = vi.fn();
const mockScheduleEmail = vi.fn();
const mockScheduleSms = vi.fn();
const mockScheduleWhatsapp = vi.fn();

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
}));

vi.mock('@lib/scheduler/tasks/SendEmailTask', () => ({
    SendEmailTask: {
        Schedule: (...args: unknown[]) => mockScheduleEmail(...args),
    },
}));

vi.mock('@lib/scheduler/tasks/SendSmsTask', () => ({
    SendSmsTask: {
        Schedule: (...args: unknown[]) => mockScheduleSms(...args),
    },
}));

vi.mock('@lib/scheduler/tasks/SendWhatsappTask', () => ({
    SendWhatsappTask: {
        Schedule: (...args: unknown[]) => mockScheduleWhatsapp(...args),
    },
}));

describe('ReminderPublisher', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        vi.clearAllMocks();
        mockReadSetting.mockResolvedValue(99);
        mockScheduleEmail.mockResolvedValue(1);
        mockScheduleSms.mockResolvedValue(2);
        mockScheduleWhatsapp.mockResolvedValue(3);
    });

    it('renders fallback Email and SMS templates and schedules delivery tasks', async () => {
        mockConnection.expect('selectManyRows', () => []);

        const publisher = new ReminderPublisher('crew.animecon.nl');
        await publisher.initialise();

        const emailSent = await publisher.publish('email', {
            userId: 42,
            shortName: 'Sara',
            emailAddress: 'sara@animecon.nl',
        }, {
            event: 'AnimeCon 2026',
            eventSlug: '2026',
            kind: 'shift',
            location: 'Amazon Room',
            startTime: '10:00',
            title: 'Main Stage Doors',
        });

        expect(emailSent).toBe(true);
        expect(mockScheduleEmail).toHaveBeenCalledWith({
            sender: 'AnimeCon 2026',
            message: {
                to: 'sara@animecon.nl',
                subject: 'Reminder: Main Stage Doors starts at 10:00',
                markdown: expect.stringContaining(
                    'https://crew.animecon.nl/schedule/2026/schedule'),
            },
            attribution: {
                sourceUserId: 99,
                targetUserId: 42,
            },
            enforceDryRun: true,
        });

        const smsSent = await publisher.publish('sms', {
            userId: 42,
            shortName: 'Sara',
            phoneNumber: '+31612345678',
        }, {
            event: 'AnimeCon 2026',
            eventSlug: '2026',
            kind: 'favourited event',
            startTime: '14:30',
            title: 'Cosplay Competition',
        });

        expect(smsSent).toBe(true);
        expect(mockScheduleSms).toHaveBeenCalledWith({
            to: '+31612345678',
            message: 'AnimeCon 2026: Cosplay Competition (favourited event) starts at 14:30.',
            attribution: {
                sourceUserId: 99,
                targetUserId: 42,
            },
            enforceDryRun: true,
        });
    });

    it('uses custom tContent template overrides and skips missing contact addresses', async () => {
        mockConnection.expect('selectManyRows', () => [
            {
                channel: 'sms',
                subject: '',
                body: 'Hi {recipient.shortName}: {message.title} @ {message.startTime}',
            },
        ]);

        const publisher = new ReminderPublisher('crew.animecon.nl');
        await publisher.initialise();

        const missingPhone = await publisher.publish('sms', {
            userId: 42,
            shortName: 'Sara',
        }, {
            event: 'AnimeCon 2026',
            eventSlug: '2026',
            kind: 'shift',
            startTime: '10:00',
            title: 'Gopher Desk',
        });
        expect(missingPhone).toBe(false);
        expect(mockScheduleSms).not.toHaveBeenCalled();

        const smsSent = await publisher.publish('sms', {
            userId: 42,
            shortName: 'Sara',
            phoneNumber: '+31612345678',
        }, {
            event: 'AnimeCon 2026',
            eventSlug: '2026',
            kind: 'shift',
            startTime: '10:00',
            title: 'Gopher Desk',
        });
        expect(smsSent).toBe(true);
        expect(mockScheduleSms).toHaveBeenCalledWith(expect.objectContaining({
            message: 'Hi Sara: Gopher Desk @ 10:00',
        }));
    });

    it('dispatches separate WhatsApp shift and favourite templates with content variables',
        async () =>
    {
        mockConnection.expect('selectManyRows', () => [
            {
                channel: 'whatsapp-shift',
                subject: 'Shift reminder',
                body: '  HXshift123  ',
            },
            {
                channel: 'whatsapp-favourite',
                subject: 'Event reminder',
                body: 'HXfav456',
            },
        ]);

        const publisher = new ReminderPublisher('crew.animecon.nl');
        await publisher.initialise();

        const shiftSent = await publisher.publish('whatsapp', {
            userId: 42,
            shortName: 'Sara',
            phoneNumber: '+31612345678',
        }, {
            event: 'AnimeCon 2026',
            eventSlug: '2026',
            kind: 'shift',
            location: 'VIP Room',
            startTime: '10:30',
            title: 'Briefing',
        });

        expect(shiftSent).toBe(true);
        expect(mockScheduleWhatsapp).toHaveBeenCalledWith({
            to: '+31612345678',
            contentSid: 'HXshift123',
            contentVariables: {
                '1': 'Briefing',
                '2': '10:30 at VIP Room',
            },
            attribution: {
                sourceUserId: 99,
                targetUserId: 42,
            },
            enforceDryRun: true,
        });

        const favouriteSent = await publisher.publish('whatsapp', {
            userId: 42,
            shortName: 'Sara',
            phoneNumber: '+31612345678',
        }, {
            event: 'AnimeCon 2026',
            eventSlug: '2026',
            kind: 'favourited event',
            startTime: '10:15',
            title: 'Lumi - Signing / Meet & Greet',
        });

        expect(favouriteSent).toBe(true);
        expect(mockScheduleWhatsapp).toHaveBeenCalledWith({
            to: '+31612345678',
            contentSid: 'HXfav456',
            contentVariables: {
                '1': 'Lumi - Signing / Meet & Greet',
                '2': '10:15',
            },
            attribution: {
                sourceUserId: 99,
                targetUserId: 42,
            },
            enforceDryRun: true,
        });

        const missingPhone = await publisher.publish('whatsapp', {
            userId: 42,
            shortName: 'Sara',
        }, {
            event: 'AnimeCon 2026',
            eventSlug: '2026',
            kind: 'shift',
            startTime: '10:30',
            title: 'Briefing',
        });
        expect(missingPhone).toBe(false);
    });

    it('skips WhatsApp delivery when the corresponding template SID is not configured', async () => {
        mockConnection.expect('selectManyRows', () => []);

        const publisher = new ReminderPublisher('crew.animecon.nl');
        await publisher.initialise();

        const sent = await publisher.publish('whatsapp', {
            userId: 42,
            shortName: 'Sara',
            phoneNumber: '+31612345678',
        }, {
            event: 'AnimeCon 2026',
            eventSlug: '2026',
            kind: 'shift',
            startTime: '10:30',
            title: 'Briefing',
        });

        expect(sent).toBe(false);
        expect(mockScheduleWhatsapp).not.toHaveBeenCalled();
    });
});
