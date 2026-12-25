// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';

import type { PaletteOptions } from '@mui/material/styles';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import { Badge } from './Badge';
import { computeM3ColorScheme } from '../lib/m3ColorScheme';

const kTestScheme = computeM3ColorScheme('#689f38');
const kTestTheme = createTheme({
    palette: {
        error: { contrastText: '#4d0808', dark: '#ba1a1a', main: '#f09494' },
        info: { main: '#94c0f7' },
        m3: {
            ambientGlow: kTestScheme.dark.ambientGlow,
            ambientGlowSoft: kTestScheme.dark.ambientGlowSoft,
            dock: kTestScheme.dark.dock,
            dockActive: kTestScheme.dark.dockActive,
            floatingNav: kTestScheme.dark.floatingNav,
            sheet: kTestScheme.dark.sheet,
            tileAccentA: kTestScheme.dark.tileAccentA,
            tileAccentB: kTestScheme.dark.tileAccentB,
            tileAccentC: kTestScheme.dark.tileAccentC,
            tileAccentD: kTestScheme.dark.tileAccentD,
            tileAccentE: kTestScheme.dark.tileAccentE,
            tileAccentF: kTestScheme.dark.tileAccentF,
            treeLine: kTestScheme.dark.treeLine,
        },
        primary: { contrastText: kTestScheme.dark.onPrimary, main: kTestScheme.dark.primary },
        secondary: {
            contrastText: kTestScheme.dark.onSecondaryContainer,
            main: kTestScheme.dark.secondaryContainer,
        },
        success: { main: '#8fd496' },
        warning: { main: '#d9b87c' },
    } as PaletteOptions,
});

function renderWithTheme(node: React.ReactElement) {
    const view = render(<ThemeProvider theme={kTestTheme}>{node}</ThemeProvider>);
    return {
        ...view,
        rerender: (next: React.ReactElement) =>
            view.rerender(<ThemeProvider theme={kTestTheme}>{next}</ThemeProvider>),
    };
}

describe('Badge', () => {
    it('formats overflow counts using max and preserves the exact boundary value', () => {
        const { rerender } = renderWithTheme(
            <Badge aria-label="Help requests" count={9} max={9} />);
        expect(screen.getByLabelText('Help requests').textContent).toBe('9');

        rerender(<Badge aria-label="Help requests" count={10} max={9} />);
        expect(screen.getByLabelText('Help requests').textContent).toBe('9+');

        rerender(<Badge aria-label="Alerts" count={100} />);
        expect(screen.getByLabelText('Alerts').textContent).toBe('99+');
    });

    it('hides non-positive standalone counts unless showZero is enabled', () => {
        const { container, rerender } = renderWithTheme(<Badge count={0} />);
        expect(container.firstChild).toBeNull();

        rerender(<Badge count={-2} />);
        expect(container.firstChild).toBeNull();

        rerender(<Badge aria-label="Zero items" count={0} showZero />);
        expect(screen.getByLabelText('Zero items').textContent).toBe('0');
    });

    it('keeps anchored children mounted when the count is zero or hidden', () => {
        const { rerender } = renderWithTheme(
            <Badge count={0}>
                <span>More</span>
            </Badge>,
        );
        expect(screen.getByText('More')).toBeTruthy();
        expect(screen.queryByText('0')).toBeNull();

        rerender(
            <Badge variant="dot" visible={false}>
                <span>Schedule</span>
            </Badge>,
        );
        expect(screen.getByText('Schedule')).toBeTruthy();
    });

    it('exposes dot badges as img when labelled and hides decorative dots from AT', () => {
        const { container, rerender } = renderWithTheme(
            <Badge aria-label="Active shift" variant="dot" />);
        const img = screen.getByRole('img', { name: 'Active shift' });
        expect(img.getAttribute('aria-hidden')).toBeNull();

        rerender(<Badge variant="dot" />);
        const dot = container.firstElementChild as HTMLElement;
        expect(dot.getAttribute('role')).toBeNull();
        expect(dot.getAttribute('aria-hidden')).toBe('true');
    });

    it('renders the integrated live dot only on standalone numeric badges', () => {
        const { rerender } = renderWithTheme(
            <Badge aria-label="3 unread" count={3} liveDot severity="error" />);
        expect(screen.getByLabelText('3 unread').querySelector('span[aria-hidden="true"]'))
            .not.toBeNull();

        rerender(
            <Badge aria-label="3 unread" count={3} liveDot severity="error">
                <span>Duty book</span>
            </Badge>,
        );
        expect(screen.getByLabelText('3 unread').querySelector('span[aria-hidden="true"]'))
            .toBeNull();
    });

    it('updates anchored counts cleanly across appear and increment transitions', () => {
        const { rerender } = renderWithTheme(
            <Badge aria-label="Pending" count={0}>
                <span>More</span>
            </Badge>,
        );
        expect(screen.getByText('More')).toBeTruthy();
        expect(screen.queryByLabelText('Pending')).toBeNull();

        rerender(
            <Badge aria-label="Pending" count={1}>
                <span>More</span>
            </Badge>,
        );
        expect(screen.getByLabelText('Pending').textContent).toBe('1');
        expect(screen.getByText('More')).toBeTruthy();

        rerender(
            <Badge aria-label="Pending" count={2}>
                <span>More</span>
            </Badge>,
        );
        expect(screen.getByLabelText('Pending').textContent).toBe('2');
        expect(screen.getByText('More')).toBeTruthy();
    });
});
