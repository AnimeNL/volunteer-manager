// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';

import { ThemeProvider, createTheme } from '@mui/material/styles';

import { VolunteerRemindersMenu, type VolunteerRemindersConfig } from './VolunteerRemindersMenu';
import { computeM3ColorScheme } from '../lib/m3ColorScheme';

import { kDefaultThemeColor } from '../Constants';

const mockUpdateReminderChannel = vi.fn();

vi.mock('./VolunteerReminderActions', () => ({
    updateReminderChannel: (...args: unknown[]) => mockUpdateReminderChannel(...args),
}));

function createTestTheme() {
    const scheme = computeM3ColorScheme(kDefaultThemeColor);
    return createTheme({
        palette: {
            m3: scheme.light,
        } as never,
    });
}

function renderMenu(overrides: Partial<VolunteerRemindersConfig> = {}) {
    const config: VolunteerRemindersConfig = {
        channel: 'off',
        emailEnabled: true,
        hasEmail: true,
        hasPhoneNumber: true,
        includeFavourites: false,
        leadMinutes: 30,
        smsEnabled: true,
        whatsappEnabled: false,
        ...overrides,
    };

    return render(
        <ThemeProvider theme={createTestTheme()}>
            <VolunteerRemindersMenu config={config} eventSlug="2026" />
        </ThemeProvider>);
}

describe('VolunteerRemindersMenu', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockUpdateReminderChannel.mockResolvedValue({ success: true });
    });

    afterEach(() => {
        cleanup();
    });

    it('opens the channel picker menu, switches optimistically, and reverts on failure',
        async () =>
    {
        const { getByRole, getByText } = renderMenu({ includeFavourites: true });

        const trigger = getByRole('button', { name: /Reminders: Off/i });
        expect(trigger.getAttribute('aria-expanded')).toBe('false');

        fireEvent.click(trigger);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(getByText(/30 minutes before shifts and favourited events\./i)).toBeTruthy();

        fireEvent.click(getByRole('menuitem', { name: /SMS/i }));
        await waitFor(() => {
            expect(mockUpdateReminderChannel).toHaveBeenCalledWith('2026', 'sms');
            expect((trigger as HTMLButtonElement).disabled).toBe(false);
        });
        expect(trigger.getAttribute('aria-label')).toBe('Reminders: SMS');

        mockUpdateReminderChannel.mockResolvedValueOnce({
            success: false,
            error: 'Server rejected update',
        });

        fireEvent.click(trigger);
        fireEvent.click(getByRole('menuitem', { name: /Off/i }));
        await waitFor(() => {
            expect(getByText('Server rejected update')).toBeTruthy();
        });
        expect(trigger.getAttribute('aria-label')).toBe('Reminders: SMS');
    });

    it('disables SMS and WhatsApp menu items when no phone number is on file', () => {
        const { getByRole } = renderMenu({
            hasPhoneNumber: false,
            smsEnabled: true,
            whatsappEnabled: true,
        });

        fireEvent.click(getByRole('button', { name: /Reminders: Off/i }));

        const smsItem = getByRole('menuitem', { name: /SMS/i });
        const whatsappItem = getByRole('menuitem', { name: /WhatsApp/i });

        expect(smsItem.getAttribute('aria-disabled')).toBe('true');
        expect(whatsappItem.getAttribute('aria-disabled')).toBe('true');
        expect(smsItem.textContent).toContain('No phone number on file');
    });

    it('hides disabled channels from the menu', () => {
        const { getByRole, queryByRole } = renderMenu({
            emailEnabled: true,
            smsEnabled: false,
            whatsappEnabled: false,
        });

        fireEvent.click(getByRole('button', { name: /Reminders: Off/i }));

        expect(queryByRole('menuitem', { name: /Off/i })).toBeTruthy();
        expect(queryByRole('menuitem', { name: /E-mail/i })).toBeTruthy();
        expect(queryByRole('menuitem', { name: /SMS/i })).toBeNull();
        expect(queryByRole('menuitem', { name: /WhatsApp/i })).toBeNull();
    });

    it('shows a paused warning in the menu when the active channel lacks a contact address', () => {
        const { getByRole, getByText } = renderMenu({
            channel: 'sms',
            hasPhoneNumber: false,
        });

        fireEvent.click(getByRole('button', { name: /Reminders: SMS/i }));
        expect(getByText(/No phone number on file — reminders are paused\./i)).toBeTruthy();
    });
});
