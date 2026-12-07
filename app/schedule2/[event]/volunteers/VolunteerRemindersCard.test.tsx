// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';

import { ThemeProvider, createTheme } from '@mui/material/styles';

import { VolunteerRemindersCard, type VolunteerRemindersConfig } from './VolunteerRemindersCard';
import { computeM3ColorScheme } from '../lib/m3ColorScheme';

import { kDefaultThemeColor } from '../Constants';

const mockUpdateReminderChannel = vi.fn();
const mockUpdateReminderExpanded = vi.fn();

vi.mock('./VolunteerReminderActions', () => ({
    updateReminderChannel: (...args: unknown[]) => mockUpdateReminderChannel(...args),
    updateReminderExpanded: (...args: unknown[]) => mockUpdateReminderExpanded(...args),
}));

function createTestTheme() {
    const scheme = computeM3ColorScheme(kDefaultThemeColor);
    return createTheme({
        palette: {
            m3: scheme.light,
        } as never,
    });
}

function renderCard(overrides: Partial<VolunteerRemindersConfig> = {}) {
    const config: VolunteerRemindersConfig = {
        channel: 'off',
        defaultExpanded: true,
        emailAddress: 'sara@animecon.nl',
        emailEnabled: true,
        includeFavourites: false,
        leadMinutes: 30,
        phoneNumber: '+31612345678',
        smsEnabled: true,
        whatsappEnabled: false,
        ...overrides,
    };

    return render(
        <ThemeProvider theme={createTestTheme()}>
            <VolunteerRemindersCard config={config} eventSlug="2026" />
        </ThemeProvider>);
}

describe('VolunteerRemindersCard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockUpdateReminderChannel.mockResolvedValue({ success: true });
        mockUpdateReminderExpanded.mockResolvedValue({ success: true });
    });

    afterEach(() => {
        cleanup();
    });

    it('remembers initial expansion state and persists toggles', () => {
        const { getByRole } = renderCard({ defaultExpanded: false });
        const headerButton = getByRole('button', { name: /Reminders/i });

        expect(headerButton.getAttribute('aria-expanded')).toBe('false');

        fireEvent.click(headerButton);
        expect(headerButton.getAttribute('aria-expanded')).toBe('true');
        expect(mockUpdateReminderExpanded).toHaveBeenCalledWith('2026', true);
    });

    it('switches channels optimistically, persists opt-in/opt-out, and reverts on failure',
        async () =>
    {
        const { getByRole, getByText } = renderCard({ includeFavourites: true });

        expect(getByText(/30 minutes before shifts and favourited events/i)).toBeTruthy();

        fireEvent.click(getByRole('button', { name: 'SMS' }));
        await waitFor(() => {
            expect(mockUpdateReminderChannel).toHaveBeenCalledWith('2026', 'sms');
            expect((getByRole('button', { name: 'Off' }) as HTMLButtonElement).disabled).toBe(false);
        });
        expect(getByText(/\+31612345678/)).toBeTruthy();

        mockUpdateReminderChannel.mockResolvedValueOnce({
            success: false,
            error: 'Server rejected update',
        });

        fireEvent.click(getByRole('button', { name: 'Off' }));
        await waitFor(() => {
            expect(getByText('Server rejected update')).toBeTruthy();
        });
        expect(getByRole('button', { name: 'SMS' }).getAttribute('aria-pressed')).toBe('true');
    });

    it('disables SMS and displays an inline hint when no phone number is on file', () => {
        const { getByRole, getByText } = renderCard({ phoneNumber: undefined });

        const smsButton = getByRole('button', { name: 'SMS' }) as HTMLButtonElement;
        expect(smsButton.disabled).toBe(true);
        expect(getByText(/Add a phone number to your profile/i)).toBeTruthy();
    });

    it('hides disabled channels and suppresses the phone hint when SMS and WhatsApp are disabled',
        () =>
    {
        const { queryByRole, queryByText } = renderCard({
            emailEnabled: true,
            phoneNumber: undefined,
            smsEnabled: false,
            whatsappEnabled: false,
        });

        expect(queryByRole('button', { name: 'Off' })).toBeTruthy();
        expect(queryByRole('button', { name: 'Email' })).toBeTruthy();
        expect(queryByRole('button', { name: 'SMS' })).toBeNull();
        expect(queryByRole('button', { name: 'WhatsApp' })).toBeNull();
        expect(queryByText(/Add a phone number to your profile/i)).toBeNull();
    });

    it('supports WhatsApp selection and disables it when no phone number is on file', () => {
        const { getByRole, getByText } = renderCard({
            phoneNumber: undefined,
            smsEnabled: false,
            whatsappEnabled: true,
        });

        const whatsappButton = getByRole('button', { name: 'WhatsApp' }) as HTMLButtonElement;
        expect(whatsappButton.disabled).toBe(true);
        expect(
            getByText(/Add a phone number to your profile to enable WhatsApp reminders/i),
        ).toBeTruthy();
    });
});
