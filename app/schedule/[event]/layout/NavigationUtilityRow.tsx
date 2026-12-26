// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useState } from 'react';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import MapIcon from '@mui/icons-material/Map';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { EmergencyContactDialog } from '../components/EventBannerChrome';
import { getSchedulePath, isNavigationPathActive } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the `<NavigationUtilityRow>` component.
 */
interface NavigationUtilityRowProps {
    /**
     * Configured emergency phone `tel:` (or `https:`) link, when available.
     */
    emergencyHref?: string;

    /**
     * Active event slug used to build the `/map` route.
     */
    eventSlug: string;

    /**
     * Whether the current event has an uploaded festival map.
     */
    hasMap: boolean;

    /**
     * Optional external handler for the Help pill (used by mobile navigation so the bottom sheet
     * can close before mounting/opening the emergency contact sheet).
     */
    onHelpAction?: () => void;

    /**
     * Optional callback invoked when navigating to the map (e.g. closing the mobile More sheet).
     */
    onNavigate?: () => void;

    /**
     * Current pathname relative to the event schedule root.
     */
    relativePathname: string;

    /**
     * Presentation variant: elevated desktop sidebar dock or touch-sized mobile sheet row.
     */
    variant: 'sheet' | 'sidebar';
}

/**
 * Shared Direction C 2-pill utility row (`[Map | Help]`) rendered as a distinct tonal dock on
 * desktop and at the top of `<MobileMoreSheet>` on mobile. Gracefully expands a single pill to
 * full width when only one utility is configured, or renders nothing when neither is available.
 */
export function NavigationUtilityRow(props: NavigationUtilityRowProps) {
    const {
        emergencyHref, eventSlug, hasMap, onHelpAction, onNavigate, relativePathname, variant,
    } = props;

    const [ helpOpen, setHelpOpen ] = useState<boolean>(false);

    if (!hasMap && !emergencyHref)
        return null;

    const isMapActive = isNavigationPathActive(relativePathname, '/map');
    const isSheet = variant === 'sheet';
    const mapHref = getSchedulePath(eventSlug, '/map');

    function handleHelpClick() {
        if (onHelpAction)
            onHelpAction();
        else
            setHelpOpen(true);
    }

    const mapPill = hasMap ? (
        <UtilityPill
            active={isMapActive}
            aria-current={isMapActive ? 'page' : undefined}
            aria-label="Festival map"
            component={Link}
            href={mapHref}
            onClick={onNavigate}
            sheet={isSheet}
            tone="map">
            { !!isMapActive && <MapIcon fontSize="small" /> }
            { !isMapActive && <MapOutlinedIcon fontSize="small" /> }
            <Typography component="span" noWrap
                        sx={{ fontWeight: isMapActive ? 700 : 600 }} variant="body2">
                Map
            </Typography>
        </UtilityPill>
    ) : null;

    const helpPill = emergencyHref ? (
        <UtilityPill
            aria-expanded={!onHelpAction ? helpOpen : undefined}
            aria-haspopup="dialog"
            aria-label="Need help? Emergency contact"
            onClick={handleHelpClick}
            sheet={isSheet}
            tone="help"
            type="button">
            <PhoneInTalkIcon fontSize="small" />
            <Typography component="span" noWrap sx={{ fontWeight: 600 }} variant="body2">
                Help
            </Typography>
        </UtilityPill>
    ) : null;

    if (isSheet) {
        return (
            <Stack aria-label="Quick actions" direction="row" role="region" spacing={1}>
                {mapPill}
                {helpPill}
            </Stack>
        );
    }

    return (
        <>
            <Box aria-label="Quick actions" role="region">
                <Typography color="textSecondary" component="div" sx={{
                    letterSpacing: '0.06em',
                    mb: 0.5,
                    px: 1,
                }} variant="overline">
                    Quick actions
                </Typography>
                <SidebarUtilityDock>
                    { !!mapPill && <Tooltip title="Festival map">{mapPill}</Tooltip> }
                    { !!helpPill && <Tooltip title="Emergency contact">{helpPill}</Tooltip> }
                </SidebarUtilityDock>
            </Box>

            { !!emergencyHref && !onHelpAction &&
                <EmergencyContactDialog
                    emergencyHref={emergencyHref}
                    onClose={() => setHelpOpen(false)}
                    open={helpOpen} /> }
        </>
    );
}

/**
 * Elevated Material Design 3 tonal utility dock differentiating desktop quick actions from the
 * navigation list below.
 */
const SidebarUtilityDock = styled(Box)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.m3.dock,
        borderRadius: kPillBorderRadius,
        boxShadow:
            `0 1px 2px ${mixColor(palette.common.black, 6)}, ` +
            `inset 0 0 0 1px ${mixColor(palette.text.primary, 6)}`,
        display: 'flex',
        gap: theme.spacing(0.625),
        padding: theme.spacing(0.625),
        ...theme.applyStyles('dark', {
            boxShadow: `inset 0 0 0 1px ${mixColor(palette.common.white, 7)}`,
        }),
    };
});

/**
 * Individual equal-width semantic utility pill inside `<NavigationUtilityRow>`.
 */
const UtilityPill = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'active' && prop !== 'sheet' && prop !== 'tone',
})<{ active?: boolean; sheet?: boolean; tone: 'help' | 'map' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        display: 'inline-flex',
        flex: '1 1 0',
        gap: theme.spacing(0.75),
        height: 36,
        justifyContent: 'center',
        minWidth: 0,
        paddingInline: theme.spacing(1.5),
        textDecoration: 'none',
        transition: theme.transitions.create([ 'background-color', 'color', 'transform' ], {
            duration: theme.transitions.duration.shortest,
        }),
        '&:active': {
            transform: 'scale(0.98)',
        },
        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
            '&:active': {
                transform: 'none',
            },
        },

        variants: [
            {
                props: { sheet: true },
                style: {
                    gap: theme.spacing(1),
                    height: 44,
                },
            },
            {
                props: { tone: 'map' },
                style: {
                    backgroundColor: mixColor(palette.primary.main, 12, palette.m3.dock),
                    color: palette.primary.main,
                    '&:hover': {
                        backgroundColor: mixColor(palette.primary.main, 20, palette.m3.dock),
                    },
                    '&:focus-visible': {
                        outline: `2px solid ${palette.primary.main}`,
                        outlineOffset: 2,
                    },
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette.primary.main, 16, palette.m3.dock),
                        '&:hover': {
                            backgroundColor: mixColor(palette.primary.main, 24, palette.m3.dock),
                        },
                    }),
                },
            },
            {
                props: { active: true, tone: 'map' },
                style: {
                    backgroundColor: palette.primary.main,
                    color: palette.primary.contrastText,
                    '&:hover': {
                        backgroundColor:
                            mixColor(palette.primary.main, 88, palette.primary.contrastText),
                    },
                    ...theme.applyStyles('dark', {
                        backgroundColor: palette.primary.main,
                        '&:hover': {
                            backgroundColor:
                                mixColor(palette.primary.main, 88, palette.primary.contrastText),
                        },
                    }),
                },
            },
            {
                props: { tone: 'help' },
                style: {
                    backgroundColor: mixColor(palette.error.main, 13, palette.m3.dock),
                    color: palette.error.main,
                    '&:hover': {
                        backgroundColor: mixColor(palette.error.main, 21, palette.m3.dock),
                    },
                    '&:focus-visible': {
                        outline: `2px solid ${palette.error.main}`,
                        outlineOffset: 2,
                    },
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette.error.main, 18, palette.m3.dock),
                        '&:hover': {
                            backgroundColor: mixColor(palette.error.main, 26, palette.m3.dock),
                        },
                    }),
                },
            },
        ],
    };
}) as ExtendButtonBase<
    ButtonBaseTypeMap<{ active?: boolean; sheet?: boolean; tone: 'help' | 'map' }>>;
