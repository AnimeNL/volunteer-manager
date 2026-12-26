// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { Inter } from 'next/font/google';
import { useEffect } from 'react';

import type { Components, PaletteOptions, Theme } from '@mui/material/styles';
import { alertClasses } from '@mui/material/Alert';
import { alertTitleClasses } from '@mui/material/AlertTitle';
import { backdropClasses } from '@mui/material/Backdrop';
import Box from '@mui/material/Box';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import { chipClasses } from '@mui/material/Chip';
import CssBaseline from '@mui/material/CssBaseline';
import { dividerClasses } from '@mui/material/Divider';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import InitColorSchemeScript from '@mui/material/InitColorSchemeScript';
import { menuItemClasses } from '@mui/material/MenuItem';
import { switchClasses } from '@mui/material/Switch';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { ThemeProvider, createTheme, styled, useColorScheme } from '@mui/material/styles';

import type { M3ColorScheme, M3TonalPalette } from './lib/m3ColorScheme';
import { mixColor } from './lib/scheduleStyles';

import { kCardBorderRadiusPx, kDesktopBreakpointPx, kIconBadgeSmBorderRadiusPx,
    kMobileNavigationClearance, kPillBorderRadius, type M3TileAccentKey } from './Constants';

/**
 * Subset of M3 tonal tokens exposed on `theme.palette.m3` (tokens without standard MUI palette
 * equivalents).
 */
type ScheduleM3Palette = Pick<
    M3TonalPalette,
    | 'ambientGlow'
    | 'ambientGlowSoft'
    | 'dock'
    | 'dockActive'
    | 'floatingNav'
    | 'sheet'
    | 'treeLine'
    | M3TileAccentKey
> & {
    errorCard: string;
};

declare module '@mui/material/styles' {
    interface Palette {
        m3: ScheduleM3Palette;
    }
    interface PaletteOptions {
        m3?: ScheduleM3Palette;
    }
}

declare module '@mui/material/Chip' {
    interface ChipPropsVariantOverrides {
        tonal: true;
    }
}

/**
 * The Inter font, loaded through Next.js' font stack, matching the administration panel.
 */
const kInterFont = Inter({
    subsets: [ 'latin' ],
    display: 'swap',
    fallback: [ 'Roboto', 'Helvetica', 'Arial', 'sans-serif' ],
});

/**
 * Props accepted by the <ScheduleTheme> component.
 */
interface ScheduleThemeProps {
    /**
     * Per-request CSP nonce forwarded to `<InitColorSchemeScript />`.
     */
    nonce?: string;

    /**
     * Precomputed Material Design 3 tonal palettes derived from `themeColor`.
     */
    scheme: M3ColorScheme;

    /**
     * Primary hex colour from the `theme-color` setting used to memoise the theme across renders.
     */
    themeColor: string;
}

/**
 * `localStorage` key storing the user's colour-scheme override for the schedule portal, kept
 * separate from the administration panel's default `mui-mode` key so the schedule can default to
 * dark mode independently.
 */
const kModeStorageKey = 'schedule-mode';

/**
 * Provides the SSR-safe MUI theme and background container for the schedule App Shell.
 */
export function ScheduleTheme(props: React.PropsWithChildren<ScheduleThemeProps>) {
    const { scheme, themeColor } = props;
    const theme = createScheduleTheme(themeColor, scheme);

    return (
        <>
            <InitColorSchemeScript attribute="class" defaultMode="dark"
                                   modeStorageKey={kModeStorageKey} nonce={props.nonce} />
            <ThemeProvider defaultMode="dark" modeStorageKey={kModeStorageKey} theme={theme}>
                <CssBaseline />
                <ScheduleThemeColorSync darkColor={scheme.dark.shell}
                                        lightColor={scheme.light.shell} />
                <ScheduleBackground>
                    {props.children}
                </ScheduleBackground>
            </ThemeProvider>
        </>
    );
}

/**
 * Attribute marking the client-managed `<meta name="theme-color">` override tag.
 */
const kThemeColorOverrideAttr = 'data-schedule-theme-color';
const kThemeColorMetaSelector = `meta[name="theme-color"][${kThemeColorOverrideAttr}]`;

/**
 * Keeps `<meta name="theme-color">` aligned with the active colour scheme, including Light / System
 * overrides chosen in the account menu.
 */
function ScheduleThemeColorSync(props: { darkColor: string; lightColor: string }) {
    const { mode, systemMode } = useColorScheme();

    useEffect(() => () => {
        document.head.querySelector(kThemeColorMetaSelector)?.remove();
    }, []);

    useEffect(() => {
        const resolvedMode = mode === 'system' ? systemMode : mode;

        if (resolvedMode !== 'dark' && resolvedMode !== 'light') {
            document.head.querySelector(kThemeColorMetaSelector)?.remove();
            return;
        }

        let meta = document.head.querySelector<HTMLMetaElement>(kThemeColorMetaSelector);
        if (!meta) {
            meta = document.createElement('meta');
            meta.name = 'theme-color';
            meta.setAttribute(kThemeColorOverrideAttr, 'true');
            document.head.prepend(meta);
        }

        meta.content = resolvedMode === 'dark' ? props.darkColor : props.lightColor;
    }, [ mode, systemMode, props.darkColor, props.lightColor ]);

    return null;
}

/**
 * Maps an M3 tonal palette into a MUI colour-scheme palette definition.
 */
function createSchemePalette(palette: M3TonalPalette, dark: boolean): PaletteOptions {
    const errorMain = dark ? '#f09494' : '#c62828';

    return {
        action: {
            hover: dark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(0, 0, 0, 0.08)',
            hoverOpacity: dark ? 0.12 : 0.10,
        },
        background: {
            default: palette.shell,
            paper: palette.card,
        },
        divider: palette.outlineVariant,
        error: {
            contrastText: dark ? '#4d0808' : '#ffffff',
            dark: '#ba1a1a',
            main: errorMain,
        },
        info: {
            main: dark ? '#94c0f7' : '#1565c0',
        },
        m3: {
            ambientGlow: palette.ambientGlow,
            ambientGlowSoft: palette.ambientGlowSoft,
            dock: palette.dock,
            dockActive: palette.dockActive,
            errorCard: mixColor(errorMain, dark ? 22 : 16, palette.sheet),
            floatingNav: palette.floatingNav,
            sheet: palette.sheet,
            tileAccentA: palette.tileAccentA,
            tileAccentB: palette.tileAccentB,
            tileAccentC: palette.tileAccentC,
            tileAccentD: palette.tileAccentD,
            tileAccentE: palette.tileAccentE,
            tileAccentF: palette.tileAccentF,
            treeLine: palette.treeLine,
        },
        primary: {
            contrastText: palette.onPrimary,
            main: palette.primary,
        },
        secondary: {
            contrastText: palette.onSecondaryContainer,
            main: palette.secondaryContainer,
        },
        success: {
            main: dark ? '#8fd496' : '#2a7033',
        },
        text: {
            primary: palette.onSurface,
            secondary: palette.onSurfaceVariant,
        },
        warning: {
            main: dark ? '#d9b87c' : '#8c5a12',
        },
    } as PaletteOptions;
}

const kThemeComponents: Partial<Components<Theme>> = {
    MuiAlert: {
        defaultProps: {
            iconMapping: {
                error: <ErrorOutlineOutlinedIcon fontSize="small" />,
                info: <InfoOutlinedIcon fontSize="small" />,
                success: <CheckCircleOutlinedIcon fontSize="small" />,
                warning: <WarningAmberOutlinedIcon fontSize="small" />,
            },
        },
        styleOverrides: {
            root: ({ ownerState, theme }) => {
                const palette = (theme.vars || theme).palette;
                const severity = ownerState.severity ?? 'info';
                return {
                    alignItems: 'center',
                    backgroundColor: mixColor(palette[severity].main, 22, palette.m3.sheet),
                    borderRadius: theme.shape.borderRadius,
                    color: palette.text.primary,
                    padding: theme.spacing(1.5),
                    [`&:has(.${alertTitleClasses.root})`]: {
                        alignItems: 'flex-start',
                    },
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette[severity].main, 24, palette.m3.sheet),
                    }),
                };
            },
            icon: ({ ownerState, theme }) => {
                const palette = (theme.vars || theme).palette;
                const severity = ownerState.severity ?? 'info';
                const mix = severity === 'success' || severity === 'warning' ? 16 : 14;
                return {
                    alignItems: 'center',
                    backgroundColor: mixColor(palette[severity].main, mix),
                    borderRadius: kIconBadgeSmBorderRadiusPx,
                    color: palette[severity].main,
                    display: 'inline-flex',
                    flexShrink: 0,
                    height: 32,
                    justifyContent: 'center',
                    marginRight: theme.spacing(1.5),
                    opacity: 1,
                    padding: 0,
                    width: 32,
                };
            },
            message: ({ theme }) => ({
                ...theme.typography.body2,
                flex: 1,
                minWidth: 0,
                padding: 0,
            }),
        },
    },
    MuiAlertTitle: {
        styleOverrides: {
            root: ({ theme }) => ({
                ...theme.typography.subtitle2,
                marginBottom: theme.spacing(0.25),
                marginTop: 0,
                [`.${alertClasses.standard}.${alertClasses.colorError} &`]: {
                    color: (theme.vars || theme).palette.error.main,
                },
                [`.${alertClasses.standard}.${alertClasses.colorInfo} &`]: {
                    color: (theme.vars || theme).palette.info.main,
                },
                [`.${alertClasses.standard}.${alertClasses.colorSuccess} &`]: {
                    color: (theme.vars || theme).palette.success.main,
                },
                [`.${alertClasses.standard}.${alertClasses.colorWarning} &`]: {
                    color: (theme.vars || theme).palette.warning.main,
                },
            }),
        },
    },
    MuiButton: {
        defaultProps: {
            disableElevation: true,
        },
        styleOverrides: {
            root: {
                borderRadius: kPillBorderRadius,
                fontWeight: 600,
                textTransform: 'none',
                transition: 'transform 120ms cubic-bezier(0.2, 0, 0, 1)',
                '&:active': {
                    transform: 'scale(0.98)',
                },
                '@media (prefers-reduced-motion: reduce)': {
                    transition: 'none',
                    '&:active': {
                        transform: 'none',
                    },
                },
            },
        },
    },
    MuiCard: {
        defaultProps: {
            elevation: 0,
        },
    },
    MuiCardContent: {
        styleOverrides: {
            root: ({ theme }) => ({
                padding: theme.spacing(1.5),
                '&:last-child': {
                    paddingBottom: theme.spacing(1.5),
                },
            }),
        },
    },
    MuiChip: {
        styleOverrides: {
            root: ({ theme }) => {
                const palette = (theme.vars || theme).palette;

                return {
                    ...theme.typography.caption,
                    borderRadius: kPillBorderRadius,
                    fontWeight: 600,
                    height: 22,
                    minWidth: 22,
                    variants: [
                        {
                            props: { size: 'small' },
                            style: {
                                height: 19,
                                minWidth: 20,
                                [`& .${chipClasses.label}`]: {
                                    paddingLeft: theme.spacing(0.625),
                                    paddingRight: theme.spacing(0.625),
                                },
                                [`& .${chipClasses.icon}`]: {
                                    fontSize: 'inherit',
                                    marginLeft: theme.spacing(0.5),
                                    marginRight: theme.spacing(-0.25),
                                },
                            },
                        },
                        {
                            props: { color: 'primary', variant: 'filled' },
                            style: {
                                backgroundColor: palette.primary.main,
                                color: palette.primary.contrastText,
                                fontWeight: 700,
                            },
                        },
                        {
                            props: { color: 'secondary', variant: 'filled' },
                            style: {
                                backgroundColor: palette.secondary.main,
                                color: palette.secondary.contrastText,
                            },
                        },
                        {
                            props: { variant: 'tonal' },
                            style: {
                                lineHeight: 1,
                                [`& .${chipClasses.label}`]: {
                                    paddingLeft: theme.spacing(1),
                                    paddingRight: theme.spacing(1),
                                },
                                [`& .${chipClasses.icon}`]: {
                                    color: 'inherit',
                                    fontSize: 'inherit',
                                    marginLeft: theme.spacing(1),
                                    marginRight: theme.spacing(-0.5),
                                },
                            },
                        },
                        {
                            props: { color: 'secondary', variant: 'tonal' },
                            style: {
                                backgroundColor: palette.secondary.main,
                                color: palette.secondary.contrastText,
                            },
                        },
                        ...([ 'error', 'info', 'primary', 'success', 'warning' ] as const).map(
                            color => ({
                                props: { color, variant: 'tonal' as const },
                                style: {
                                    backgroundColor: mixColor(palette[color].main, 15),
                                    boxShadow: `inset 0 0 0 1px ${mixColor(palette[color].main, 24)}`,
                                    color: palette[color].main,
                                    ...theme.applyStyles('dark', {
                                        backgroundColor: mixColor(palette[color].main, 20),
                                        boxShadow:
                                            `inset 0 0 0 1px ${mixColor(palette[color].main, 30)}`,
                                    }),
                                },
                            })),
                        {
                            props: { clickable: true, color: 'primary', variant: 'tonal' },
                            style: {
                                backgroundColor: mixColor(palette.primary.main, 14),
                                boxShadow: 'none',
                                height: 24,
                                paddingLeft: theme.spacing(0.625),
                                paddingRight: theme.spacing(0.625),
                                '&:hover': {
                                    backgroundColor: mixColor(palette.primary.main, 22),
                                },
                                [`& .${chipClasses.label}`]: {
                                    paddingLeft: theme.spacing(0.625),
                                    paddingRight: theme.spacing(0.625),
                                },
                            },
                        },
                    ],
                };
            },
            label: ({ theme }) => ({
                paddingLeft: theme.spacing(0.75),
                paddingRight: theme.spacing(0.75),
            }),
        },
    },
    MuiCssBaseline: {
        styleOverrides: theme => {
            const palette = (theme.vars || theme).palette;

            return {
                [theme.breakpoints.up('md')]: {
                    // Reserve symmetrical desktop scrollbar gutters so toggling between short and tall
                    // views never resizes or shifts the centred shell. Keep them active when MUI
                    // locks body scroll, neutralise MUI's redundant body padding, and dim the root
                    // gutter background in sync with visible modal backdrops so no un-dimmed strips
                    // show.
                    html: {
                        backgroundColor: palette.background.default,
                        scrollbarGutter: 'stable both-edges',
                        transition: theme.transitions.create('background-color', {
                            duration: theme.transitions.duration.leavingScreen,
                        }),
                        '@media (prefers-reduced-motion: reduce)': {
                            transition: 'none',
                        },
                    },
                    [`html:has(.${backdropClasses.root}:not(.${backdropClasses.invisible})` +
                        '[style*="opacity: 1"])']: {
                        backgroundColor:
                            mixColor(palette.common.black, 50, palette.background.default),
                        transitionDuration: `${theme.transitions.duration.enteringScreen}ms`,
                    },
                    body: {
                        paddingRight: '0 !important',
                    },
                },
            };
        },
    },
    MuiDialog: {
        styleOverrides: {
            paper: ({ theme }) => ({
                backgroundColor: (theme.vars || theme).palette.m3.dock,
                backgroundImage: 'none',
                borderRadius: 28,
            }),
        },
    },
    MuiDialogActions: {
        styleOverrides: {
            root: ({ theme }) => ({
                padding: theme.spacing(0, 3, 2.5),
            }),
        },
    },
    MuiDialogContent: {
        styleOverrides: {
            root: ({ theme }) => ({
                padding: theme.spacing(1, 3, 2),
            }),
        },
    },
    MuiDialogTitle: {
        styleOverrides: {
            root: ({ theme }) => ({
                ...theme.typography.h6,
                padding: theme.spacing(2.5, 3, 1.25),
            }),
        },
    },
    MuiDrawer: {
        styleOverrides: {
            paper: ({ ownerState, theme }) => ownerState.anchor === 'bottom' ? {
                backgroundColor: (theme.vars || theme).palette.m3.dock,
                backgroundImage: 'none',
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
            } : {},
        },
    },
    MuiInputBase: {
        styleOverrides: {
            sizeSmall: ({ theme }) => ({
                ...theme.typography.body2,
            }),
        },
    },
    MuiLinearProgress: {
        styleOverrides: {
            bar: {
                borderRadius: kPillBorderRadius,
            },
            root: {
                borderRadius: kPillBorderRadius,
            },
        },
    },
    MuiListItemIcon: {
        styleOverrides: {
            root: {
                minWidth: 36,
            },
        },
    },
    MuiMenu: {
        styleOverrides: {
            list: {
                padding: 0,
            },
            paper: ({ theme }) => ({
                backgroundColor: (theme.vars || theme).palette.m3.dock,
                borderRadius: 24,
                marginTop: theme.spacing(1),
                padding: theme.spacing(1),
            }),
        },
    },
    MuiMenuItem: {
        styleOverrides: {
            root: ({ theme }) => {
                const palette = (theme.vars || theme).palette;

                return {
                    borderRadius: kPillBorderRadius,
                    minHeight: 38,
                    paddingInline: theme.spacing(1.5),
                    [`& + .${dividerClasses.root}`]: {
                        marginBottom: theme.spacing(0.5),
                        marginTop: theme.spacing(0.5),
                    },
                    [`&.${menuItemClasses.selected}`]: {
                        backgroundColor: palette.secondary.main,
                        color: palette.secondary.contrastText,
                        fontWeight: 600,
                        '&:hover': {
                            backgroundColor:
                                mixColor(palette.secondary.main, 88, palette.secondary.contrastText),
                        },
                    },
                };
            },
        },
    },
    MuiPaper: {
        styleOverrides: {
            root: {
                backgroundImage: 'none',
            },
        },
    },
    MuiSnackbar: {
        styleOverrides: {
            root: ({ ownerState, theme }) => ownerState.anchorOrigin?.vertical === 'top' ? {} : {
                [theme.breakpoints.down('md')]: {
                    bottom: kMobileNavigationClearance,
                },
                [theme.breakpoints.up('md')]: {
                    bottom: 24,
                },
            },
        },
    },
    MuiSwitch: {
        styleOverrides: {
            root: {
                height: 28,
                overflow: 'visible',
                padding: 0,
                width: 48,
            },
            switchBase: ({ theme }) => {
                const palette = (theme.vars || theme).palette;

                return {
                    alignItems: 'center',
                    display: 'flex',
                    height: 28,
                    justifyContent: 'center',
                    left: 0,
                    padding: 0,
                    top: 0,
                    transitionDuration: '180ms',
                    width: 28,
                    [`&.${switchClasses.checked}`]: {
                        color: palette.primary.contrastText,
                        transform: 'translateX(20px)',
                        [`& .${switchClasses.thumb}`]: {
                            backgroundColor: palette.primary.contrastText,
                            height: 20,
                            width: 20,
                        },
                        [`& + .${switchClasses.track}`]: {
                            backgroundColor: palette.primary.main,
                            boxShadow: 'none',
                            opacity: 1,
                        },
                    },
                    [`&.${switchClasses.disabled}`]: {
                        [`& + .${switchClasses.track}`]: {
                            opacity: 0.45,
                        },
                    },
                };
            },
            thumb: ({ theme }) => ({
                backgroundColor: (theme.vars || theme).palette.text.secondary,
                boxShadow: 'none',
                height: 16,
                transition: theme.transitions.create([ 'background-color', 'height', 'width' ], {
                    duration: theme.transitions.duration.shorter,
                }),
                width: 16,
                '@media (prefers-reduced-motion: reduce)': {
                    transition: 'none',
                },
            }),
            track: ({ theme }) => {
                const palette = (theme.vars || theme).palette;

                return {
                    backgroundColor: mixColor(palette.text.primary, 12, palette.m3.sheet),
                    borderRadius: kPillBorderRadius,
                    boxShadow: `inset 0 0 0 1px ${palette.divider}`,
                    opacity: 1,
                    transition: theme.transitions.create([ 'background-color', 'box-shadow' ], {
                        duration: theme.transitions.duration.shorter,
                    }),
                    '@media (prefers-reduced-motion: reduce)': {
                        transition: 'none',
                    },
                };
            },
        },
    },
    MuiTooltip: {
        styleOverrides: {
            arrow: ({ theme }) => ({
                color: (theme.vars || theme).palette.primary.main,
            }),
            tooltip: ({ theme }) => ({
                backgroundColor: (theme.vars || theme).palette.primary.main,
                color: (theme.vars || theme).palette.primary.contrastText,
            }),
        },
    },
};

let kLastThemeColor: string | undefined;
let kLastTheme: Theme | undefined;

/**
 * Builds the SSR-safe Material Design 3 Expressive MUI theme configured with CSS variables and
 * `class`-based colour schemes so the App Shell prerenders cleanly on the server and pairs with
 * the root `<InitColorSchemeScript />`.
 */
function createScheduleTheme(themeColor: string, scheme: M3ColorScheme): Theme {
    if (kLastThemeColor === themeColor && kLastTheme)
        return kLastTheme;

    const theme = createTheme({
        breakpoints: {
            values: {
                xs: 0,
                sm: 600,
                md: kDesktopBreakpointPx,
                lg: 1200,
                xl: 1536,
            },
        },
        colorSchemes: {
            dark: { palette: createSchemePalette(scheme.dark, /* dark= */ true) },
            light: { palette: createSchemePalette(scheme.light, /* dark= */ false) },
        },
        components: kThemeComponents as Components<Theme>,
        cssVariables: {
            colorSchemeSelector: 'class',
        },
        shape: {
            borderRadius: kCardBorderRadiusPx,
        },
        typography: {
            fontFamily: kInterFont.style.fontFamily,
            h6: { fontWeight: 600, lineHeight: 1.3 },
            subtitle1: { fontWeight: 600, lineHeight: 1.3 },
            subtitle2: { fontWeight: 600, lineHeight: 1.3 },
            body2: { lineHeight: 1.35 },
            caption: { fontVariantNumeric: 'tabular-nums', lineHeight: 1.35 },
            overline: { fontWeight: 600, lineHeight: 1.35 },
        },
    });

    kLastThemeColor = themeColor;
    kLastTheme = theme;
    return theme;
}

/**
 * Full-viewport M3 tonal shell container with a subtle centred top ambient gradient that lightens
 * in dark mode and darkens in light mode via SSR-safe CSS variables.
 */
const ScheduleBackground = styled(Box)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.background.default,
        backgroundImage:
            `linear-gradient(to bottom, ${palette.background.default} 0%, transparent 40px), ` +
            `radial-gradient(60% 480px at 50% 0%, ${palette.m3.ambientGlow} 0%, ` +
            `${palette.m3.ambientGlowSoft} 50%, transparent 100%)`,
        backgroundRepeat: 'no-repeat',
        color: palette.text.primary,
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        overflow: 'hidden',

        [theme.breakpoints.up('md')]: {
            height: 'auto',
            minHeight: '100dvh',
            overflow: 'visible',
        },
    };
});
