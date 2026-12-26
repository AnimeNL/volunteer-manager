// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useState } from 'react';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/**
 * Gradient scrim overlaid on event banners to keep foreground titles readable.
 */
export const BannerScrim = styled(Box, {
    shouldForwardProp: prop => prop !== 'surface',
})<{ surface: 'sheet' | 'dark' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        inset: 0,
        pointerEvents: 'none',
        position: 'absolute',
        variants: [
            {
                props: { surface: 'dark' },
                style: {
                    background:
                        `linear-gradient(180deg, transparent 25%, ` +
                        `${mixColor(palette.common.black, 52)} 65%, ` +
                        `${mixColor(palette.common.black, 88)} 100%)`,
                },
            },
            {
                props: { surface: 'sheet' },
                style: {
                    background:
                        `linear-gradient(180deg, transparent 45%, ` +
                        `${mixColor(palette.m3.sheet, 55)} 76%, ` +
                        `${palette.m3.sheet} 100%)`,
                },
            },
        ],
    };
});

/**
 * Banner heading text with surface-matched colour and subtle legibility shadow.
 */
export const BannerHeading = styled(Typography, {
    shouldForwardProp: prop => prop !== 'surface',
})<{ surface: 'sheet' | 'dark' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        letterSpacing: '-0.01em',
        variants: [
            {
                props: { surface: 'dark' },
                style: {
                    color: palette.common.white,
                    textShadow:
                        `0 1px 3px ${mixColor(palette.common.black, 85)}, ` +
                        `0 0 8px ${mixColor(palette.common.black, 45)}`,
                },
            },
            {
                props: { surface: 'sheet' },
                style: {
                    color: palette.text.primary,
                    textShadow: `0 1px 6px ${palette.m3.sheet}`,
                },
            },
        ],
    };
});

/**
 * Banner subtitle text with surface-matched colour and subtle legibility shadow.
 */
export const BannerSubtitle = styled(Typography, {
    shouldForwardProp: prop => prop !== 'surface',
})<{ surface: 'sheet' | 'dark' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        variants: [
            {
                props: { surface: 'dark' },
                style: {
                    color: mixColor(palette.common.white, 82),
                    textShadow: `0 1px 3px ${mixColor(palette.common.black, 75)}`,
                },
            },
            {
                props: { surface: 'sheet' },
                style: {
                    color: palette.text.secondary,
                    textShadow: `0 1px 4px ${palette.m3.sheet}`,
                },
            },
        ],
    };
});

/**
 * Translucent frosted-glass icon button overlaid on the top-right corner of the event banner.
 */
const BannerActionButton = styled(IconButton)<{
    component?: React.ElementType;
    href?: string;
}>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backdropFilter: 'blur(8px)',
        backgroundColor: mixColor(palette.common.black, 47),
        color: palette.common.white,
        height: 36,
        width: 36,
        '&:hover': {
            backgroundColor: mixColor(palette.common.black, 60),
        },
    };
});

/**
 * Translucent frosted-glass pill button for the "Need help?" action on the event banner.
 */
const HelpPillButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backdropFilter: 'blur(8px)',
        backgroundColor: mixColor(palette.error.dark, 76),
        borderRadius: kPillBorderRadius,
        color: palette.common.white,
        display: 'inline-flex',
        gap: theme.spacing(0.75),
        height: 36,
        paddingLeft: theme.spacing(1.5),
        paddingRight: theme.spacing(1.5),
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shortest,
        }),
        '&:hover': {
            backgroundColor: mixColor(palette.error.dark, 86),
        },
    };
});

/**
 * Props accepted by the `<EmergencyContactDialog>` component.
 */
interface EmergencyContactDialogProps {
    /**
     * Full `tel:` (or `https:`) link opened by the primary call button.
     */
    emergencyHref: string;

    /**
     * Called when the dialog should close.
     */
    onClose: () => void;

    /**
     * Whether the emergency contact dialog or bottom sheet is open.
     */
    open: boolean;
}

/**
 * Shared responsive emergency contact dialog (desktop modal / mobile bottom sheet) triggered from
 * both the overview banner and the navigation Help utility pill.
 */
export function EmergencyContactDialog(props: EmergencyContactDialogProps) {
    const { emergencyHref, onClose, open } = props;

    return (
        <ResponsiveDialog
            additionalButtons={
                <Button
                    color="error"
                    component="a"
                    href={emergencyHref}
                    onClick={onClose}
                    size="small"
                    startIcon={ <PhoneInTalkIcon fontSize="small" /> }
                    variant="contained">
                    Call Operations
                </Button>
            }
            description={
                'Give us a call. Someone on the team is always around to help you out, ' +
                'whatever’s going on.'
            }
            maxWidth="xs"
            onClose={onClose}
            open={open}
            title="Need help?">
            <Alert severity="warning">
                Is it a life-threatening emergency? Call <strong>112</strong> straight away.
            </Alert>
        </ResponsiveDialog>
    );
}

/**
 * Props accepted by the `<BannerActions>` component.
 */
interface BannerActionsProps {
    /**
     * Full `tel:` link opened from the "Need help?" confirmation dialog, when configured.
     */
    emergencyHref?: string;

    /**
     * In-app festival map route opened by the map button, when a map is uploaded.
     */
    mapHref?: string;
}

/**
 * Renders the top-right "Need help?" pill and festival map icon button on the event banner.
 */
export function BannerActions(props: BannerActionsProps) {
    const { emergencyHref, mapHref } = props;
    const [ helpOpen, setHelpOpen ] = useState(false);

    return (
        <>
            <Stack direction="row" spacing={1} sx={{
                position: 'absolute',
                right: 10,
                top: 10,
                zIndex: 1,
            }}>
                { !!emergencyHref &&
                    <HelpPillButton onClick={() => setHelpOpen(true)} type="button">
                        <PhoneInTalkIcon fontSize="small" />
                        <Typography component="span" sx={{ fontWeight: 600 }} variant="caption">
                            Need help?
                        </Typography>
                    </HelpPillButton> }
                { !!mapHref &&
                    <Tooltip title="Festival map">
                        <BannerActionButton
                            aria-label="Open festival map"
                            component={Link}
                            href={mapHref}
                            size="small">
                            <MapOutlinedIcon fontSize="small" />
                        </BannerActionButton>
                    </Tooltip> }
            </Stack>

            { !!emergencyHref &&
                <EmergencyContactDialog
                    emergencyHref={emergencyHref}
                    onClose={() => setHelpOpen(false)}
                    open={helpOpen} /> }
        </>
    );
}
