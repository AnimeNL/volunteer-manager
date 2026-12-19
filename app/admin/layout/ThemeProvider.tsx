// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { Inter } from 'next/font/google';

import type {} from '@mui/x-data-grid-premium/themeAugmentation';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider as MuiThemeProvider, createTheme, type Color } from '@mui/material/styles';

import type { ColorPalette } from './ThemeUtilities';

/**
 * The Inter font, loaded through NextJS' font stack, with default settings for Material UI.
 */
const kInterFont = Inter({
    subsets: [ 'latin' ],
    display: 'swap',
    fallback: [ 'Roboto', 'Helvetica', 'Arial', 'sans-serif' ],
});

/**
 * Type augmentations for additional properties we add to the default theme.
 */
declare module '@mui/material/styles' {
    interface TypeBackground {
        sidebar: string | undefined;
    }

    interface Palette {
        backgroundHighlight: Color | string;
        backgroundWarning: Color | string;
        primaryPalette: Color;
    }

    interface PaletteOptions {
        backgroundHighlight: Color | string;
        backgroundWarning?: Color | string;
        primaryPalette: Color;
    }
}

/**
 * Props accepted by the <ThemeProvider> component.
 */
interface ThemeProviderProps {
    /**
     * Per-request CSP nonce forwarded to MUI components that inject `<style>` elements directly.
     */
    nonce?: string;

    /**
     * Colour palette that should be used for the administration interface.
     */
    palette: ColorPalette;
}

/**
 * Provider that is able to give context to all child elements about the appearance, colours, fonts
 * and other settings associated wdith displaying this particular page.
 */
export function ThemeProvider(props: React.PropsWithChildren<ThemeProviderProps>) {
    // Prefer the active document's nonce on the client so soft navigations from non-admin routes
    // keep matching the initial document's CSP header rather than the RSC response's nonce.
    const nonce =
        (typeof window !== 'undefined' ? globalThis.__webpack_nonce__ : undefined) ?? props.nonce;

    const theme = createTheme({
        colorSchemes: {
            dark: {
                palette: {
                    primary: { main: props.palette[500] },
                    primaryPalette: props.palette,
                    backgroundHighlight: props.palette[900],
                    backgroundWarning: '#5d2f00',
                    background: {
                        default: '#1e1e1e',
                        paper: '#272727',
                        sidebar: '#0a0a0a',
                    },
                } as any,  // fixme
            },
            light: {
                palette: {
                    primary: { main: props.palette[500] },
                    primaryPalette: props.palette,
                    backgroundHighlight: props.palette[50],
                    backgroundWarning: '#fff3e0',
                    background: {
                        default: '#eff3f4',
                        paper: '#ffffff',
                        sidebar: '#0a0a0a',
                    },
                } as any,  // fixme
            },
        },
        components: {
            MuiDataGrid: {
                defaultProps: {
                    nonce,
                },
            },
            MuiTooltip: {
                styleOverrides: {
                    arrow: {
                        color: props.palette[800],
                    },
                    tooltip: {
                        backgroundColor: props.palette[800],
                        color: '#ffffff',
                    },
                },
            },
        },
        cssVariables: {
            colorSchemeSelector: 'class',
        },
        shape: {
            borderRadius: 8,
        },
        typography: {
            fontFamily: kInterFont.style.fontFamily,
        },
    });

    return (
        <MuiThemeProvider theme={theme}>
            <CssBaseline />
            {props.children}
        </MuiThemeProvider>
    );
}
