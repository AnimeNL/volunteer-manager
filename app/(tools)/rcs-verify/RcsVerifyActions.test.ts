// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { sendRcsVerificationMessage, verifyAccessCode } from './RcsVerifyActions';

const mockGetStaticContent = vi.fn();
const mockReadSetting = vi.fn();
const mockSendSmsMessage = vi.fn();

vi.mock('next/headers', () => ({
    headers: () => Promise.resolve(new Headers()),
}));

vi.mock('@lib/auth', () => ({
    getAuthenticationContext: () => Promise.resolve({
        access: new AccessControl({ /* visitor */ }),
        user: undefined,
    }),
}));

vi.mock('@lib/ErrorLog', () => ({
    RecordErrorLog: vi.fn(),
    kLogSeverity: { Warning: 'Warning', Error: 'Error' },
}));

vi.mock('@lib/Content', () => ({
    getStaticContent: (...args: unknown[]) => mockGetStaticContent(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
}));

vi.mock('@lib/integrations/twilio', () => ({
    createTwilioClient: () => Promise.resolve({
        sendSmsMessage: (...args: unknown[]) => mockSendSmsMessage(...args),
    }),
}));

describe('RcsVerifyActions', () => {
    const originalVerificationCode = process.env.APP_RCS_VERIFICATION_CODE;

    beforeEach(() => {
        vi.clearAllMocks();
        process.env.APP_RCS_VERIFICATION_CODE = '7R4Zmb43';
        mockReadSetting.mockResolvedValue(42);
        mockSendSmsMessage.mockResolvedValue(true);
    });

    afterEach(() => {
        if (originalVerificationCode === undefined)
            delete process.env.APP_RCS_VERIFICATION_CODE;
        else
            process.env.APP_RCS_VERIFICATION_CODE = originalVerificationCode;
    });

    it('rejects access when the verification code is missing or invalid', async () => {
        const wrongResult = await verifyAccessCode({ code: 'wrong-code' });
        expect(wrongResult.success).toBe(false);

        delete process.env.APP_RCS_VERIFICATION_CODE;
        const unconfiguredResult = await verifyAccessCode({ code: '7R4Zmb43' });
        expect(unconfiguredResult.success).toBe(false);
    });

    it('accepts access when the verification code matches', async () => {
        const result = await verifyAccessCode({ code: ' 7R4Zmb43 ' });
        expect(result.success).toBe(true);
    });

    it('rejects message dispatch with an invalid verification code or phone number', async () => {
        const badCode = await sendRcsVerificationMessage({
            code: 'invalid',
            phoneNumber: '+31612345678',
            action: 'opt-in',
        });
        expect(badCode.success).toBe(false);
        expect(mockSendSmsMessage).not.toHaveBeenCalled();

        const badPhone = await sendRcsVerificationMessage({
            code: '7R4Zmb43',
            phoneNumber: '0612345678',
            action: 'opt-in',
        });
        expect(badPhone.success).toBe(false);
        expect(mockSendSmsMessage).not.toHaveBeenCalled();
    });

    it('sends opt-in, example, and opt-out messages using their respective content paths', async () => {
        const cases = [
            { action: 'opt-in', path: [ 'communication', 'rcs', 'opt-in' ], body: 'Opted in!' },
            { action: 'example', path: [ 'communication', 'rcs', 'example' ], body: 'Shift at 10:00' },
            { action: 'opt-out', path: [ 'communication', 'rcs', 'opt-out' ], body: 'Opted out!' },
        ] as const;

        for (const testCase of cases) {
            vi.clearAllMocks();
            mockReadSetting.mockResolvedValue(42);
            mockGetStaticContent.mockResolvedValue({
                title: testCase.action,
                markdown: `  ${testCase.body}  `,
            });

            const result = await sendRcsVerificationMessage({
                code: '7R4Zmb43',
                phoneNumber: '+31612345678',
                action: testCase.action,
            });

            expect(result.success).toBe(true);
            expect(mockGetStaticContent).toHaveBeenCalledWith(testCase.path, { disableJsx: true });
            expect(mockSendSmsMessage).toHaveBeenCalledWith(42, {
                to: '+31612345678',
                body: testCase.body,
                attribution: {
                    senderUserId: 42,
                },
            });
        }
    });

    it('fails cleanly when the configured content template is missing', async () => {
        mockGetStaticContent.mockResolvedValue(undefined);

        const result = await sendRcsVerificationMessage({
            code: '7R4Zmb43',
            phoneNumber: '+31612345678',
            action: 'opt-in',
        });

        expect(result.success).toBe(false);
        expect(mockSendSmsMessage).not.toHaveBeenCalled();
    });
});
