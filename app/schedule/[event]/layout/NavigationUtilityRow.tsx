// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import type { Theme } from '@mui/material/styles';
import ButtonBase from '@mui/material/ButtonBase';
import MapIcon from '@mui/icons-material/Map';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { getSchedulePath, isNavigationPathActive } from '../lib/navigationTypes';
import { mixColor, omitProps } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

interface NavigationUtilityRowProps {
    emergencyHref?: string;
    eventSlug: string;
    hasMap: boolean;
    onHelpAction: () => void;
    onNavigate?: () => void;
    relativePathname: string;
}

/**
 * Shared 2-pill utility row (`[Map | Help]`) rendered at the top of the mobile More bottom sheet.
 * Expands a single pill to full width when only one is configured.
 */
export function NavigationUtilityRow(props: NavigationUtilityRowProps) {
    const {
        emergencyHref, eventSlug, hasMap, onHelpAction, onNavigate, relativePathname,
    } = props;

    if (!hasMap && !emergencyHref)
        return null;

    const isMapActive = isNavigationPathActive(relativePathname, '/map');

    const mapPill = hasMap ? (
        <UtilityPill
            active={isMapActive}
            aria-current={isMapActive ? 'page' : undefined}
            aria-label="Festival map"
            component={Link}
            href={getSchedulePath(eventSlug, '/map')}
            onClick={onNavigate}
            tone="map">
            { isMapActive && <MapIcon fontSize="small" /> }
            { !isMapActive && <MapOutlinedIcon fontSize="small" /> }
            <Typography component="span" noWrap
                        sx={{ fontWeight: isMapActive ? 700 : 600 }} variant="body2">
                Map
            </Typography>
        </UtilityPill>
    ) : null;

    const helpPill = emergencyHref ? (
        <UtilityPill
            aria-haspopup="dialog"
            aria-label="Need help? Emergency contact"
            onClick={onHelpAction}
            tone="help"
            type="button">
            <PhoneInTalkIcon fontSize="small" />
            <Typography component="span" noWrap sx={{ fontWeight: 600 }} variant="body2">
                Help
            </Typography>
        </UtilityPill>
    ) : null;

    return (
        <Stack aria-label="Quick actions" direction="row" role="region" spacing={1}>
            {mapPill}
            {helpPill}
        </Stack>
    );
}

function tonalPill(theme: Theme, color: string, lightPct: number, darkPct: number) {
    const dock = (theme.vars || theme).palette.m3.dock;
    return {
        backgroundColor: mixColor(color, lightPct, dock),
        color,
        '&:hover': { backgroundColor: mixColor(color, lightPct + 8, dock) },
        '&:focus-visible': { outline: `2px solid ${color}`, outlineOffset: 2 },
        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(color, darkPct, dock),
            '&:hover': { backgroundColor: mixColor(color, darkPct + 8, dock) },
        }),
    };
}

const UtilityPill = styled(ButtonBase, {
    shouldForwardProp: omitProps('active', 'tone'),
})<{ active?: boolean; tone: 'help' | 'map' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const activeMapStyle = {
        backgroundColor: palette.primary.main,
        color: palette.primary.contrastText,
        '&:hover': {
            backgroundColor: mixColor(palette.primary.main, 88, palette.primary.contrastText),
        },
    };

    return {
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        display: 'inline-flex',
        flex: '1 1 0',
        gap: theme.spacing(1),
        height: 44,
        justifyContent: 'center',
        minWidth: 0,
        paddingInline: theme.spacing(1.5),
        textDecoration: 'none',
        transition: theme.transitions.create([ 'background-color', 'color', 'transform' ], {
            duration: theme.transitions.duration.shortest,
        }),
        '&:active': { transform: 'scale(0.98)' },
        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
            '&:active': { transform: 'none' },
        },
        variants: [
            { props: { tone: 'map' }, style: tonalPill(theme, palette.primary.main, 12, 16) },
            {
                props: { active: true, tone: 'map' },
                style: { ...activeMapStyle, ...theme.applyStyles('dark', activeMapStyle) },
            },
            { props: { tone: 'help' }, style: tonalPill(theme, palette.error.main, 13, 18) },
        ],
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<{ active?: boolean; tone: 'help' | 'map' }>>;
