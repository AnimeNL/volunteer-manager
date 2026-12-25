// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { ButtonTypeMap, ExtendButton } from '@mui/material/Button';
import Button, { buttonClasses } from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

/**
 * Supported tonal variants for `<ActionPillButton>`.
 */
type ActionPillTone = 'error' | 'primary' | 'secondary' | 'success' | 'surface';

/**
 * Compact Material Design 3 pill button shared across shift actions, detail links, and copy
 * controls inside the schedule portal.
 */
export const ActionPillButton = styled(Button, {
    shouldForwardProp: prop => prop !== 'tone',
})<{ tone?: ActionPillTone }>(({ theme, tone = 'surface' }) => {
    const palette = (theme.vars || theme).palette;

    return {
        ...theme.typography.caption,
        flexShrink: 0,
        fontWeight: 600,
        minWidth: 0,
        padding: theme.spacing(0.375, 1.375),
        ...(tone === 'surface' && {
            backgroundColor: mixColor(palette.m3.sheet, 45),
            color: palette.text.primary,
            fontWeight: 500,
            '&:hover': {
                backgroundColor: mixColor(palette.m3.sheet, 65),
            },
            [`&.${buttonClasses.disabled}`]: {
                backgroundColor: mixColor(palette.m3.sheet, 30),
                color: palette.text.disabled,
            },
        }),
        ...(tone === 'primary' && {
            backgroundColor: palette.primary.main,
            color: palette.primary.contrastText,
            '&:hover': {
                backgroundColor: palette.primary.main,
                opacity: 0.92,
            },
        }),
        ...(tone === 'secondary' && {
            backgroundColor: palette.secondary.main,
            color: palette.secondary.contrastText,
            '&:hover': {
                backgroundColor:
                    mixColor(palette.secondary.main, 88, palette.secondary.contrastText),
            },
        }),
        ...(tone === 'error' && {
            backgroundColor: mixColor(palette.error.main, 16, palette.m3.sheet),
            color: palette.error.main,
            '&:hover': {
                backgroundColor: mixColor(palette.error.main, 22, palette.m3.sheet),
            },
            ...theme.applyStyles('dark', {
                backgroundColor: mixColor(palette.error.main, 22, palette.m3.sheet),
                '&:hover': {
                    backgroundColor: mixColor(palette.error.main, 28, palette.m3.sheet),
                },
            }),
        }),
        ...(tone === 'success' && {
            backgroundColor: mixColor(palette.success.main, 16, palette.m3.sheet),
            color: palette.success.main,
            '&:hover': {
                backgroundColor: mixColor(palette.success.main, 22, palette.m3.sheet),
            },
        }),
    };
}) as ExtendButton<ButtonTypeMap<{ tone?: ActionPillTone }>>;

/**
 * Primary `<Header>` CTA rendering a labelled pill button on desktop (`md+`) and, by default, a
 * compact circular icon button on mobile.
 */
export function HeaderActionButton(props: {
    compactOnMobile?: boolean;
    icon: React.ReactNode;
    label: string;
    onClick: () => void;
}) {
    const { compactOnMobile = true, icon, label, onClick } = props;

    return (
        <>
            <Button
                color="primary"
                onClick={onClick}
                size="small"
                startIcon={icon}
                sx={{
                    display: compactOnMobile ? { xs: 'none', md: 'inline-flex' } : 'inline-flex',
                    whiteSpace: 'nowrap',
                }}
                variant="contained">
                {label}
            </Button>

            { compactOnMobile &&
                <Tooltip title={label}>
                    <IconButton
                        aria-label={label}
                        onClick={onClick}
                        sx={{
                            bgcolor: 'primary.main',
                            color: 'primary.contrastText',
                            display: { xs: 'inline-flex', md: 'none' },
                            '&:hover': { bgcolor: 'primary.main', opacity: 0.92 },
                        }}>
                        {icon}
                    </IconButton>
                </Tooltip> }
        </>
    );
}
