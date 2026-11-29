// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

/**
 * Supported semantic severity levels for `<Alert>`.
 */
type AlertSeverity = 'error' | 'info' | 'success' | 'warning';

/**
 * Props accepted by the `<Alert>` component.
 */
interface AlertProps {
    /**
     * Semantic severity determining the tonal surface tint, leading icon badge, and title colour.
     */
    severity: AlertSeverity;

    /**
     * Optional bold heading displayed above the alert body in the severity's accent colour.
     */
    title?: React.ReactNode;
}

/**
 * Leading icon rendered for each `<Alert>` severity level.
 */
const kSeverityIcons: Record<AlertSeverity, React.ReactNode> = {
    error: <ErrorOutlineOutlinedIcon fontSize="inherit" />,
    info: <InfoOutlinedIcon fontSize="inherit" />,
    success: <CheckCircleOutlinedIcon fontSize="inherit" />,
    warning: <WarningAmberOutlinedIcon fontSize="inherit" />,
};

/**
 * Shared borderless Material Design 3 tonal alert surface for the schedule portal.
 */
export function Alert(props: React.PropsWithChildren<AlertProps>) {
    const { children, severity, title } = props;

    return (
        <AlertRoot
            hasTitle={!!title}
            role={severity === 'error' || severity === 'warning' ? 'alert' : 'status'}
            severity={severity}>
            <AlertIconBadge aria-hidden="true" severity={severity}>
                {kSeverityIcons[severity]}
            </AlertIconBadge>
            <Stack spacing={0.25} sx={{ flex: '1 1 auto', minWidth: 0 }}>
                { !!title &&
                    <Typography
                        component="div"
                        variant="subtitle2"
                        sx={{ color: `${severity}.main` }}>
                        {title}
                    </Typography> }
                <Typography component="div" variant="body2" color="textPrimary">
                    {children}
                </Typography>
            </Stack>
        </AlertRoot>
    );
}

const AlertRoot = styled(Box, {
    shouldForwardProp: prop => prop !== 'hasTitle' && prop !== 'severity',
})<{ hasTitle: boolean; severity: AlertSeverity }>(({ hasTitle, severity, theme }) => {
    const palette = (theme.vars || theme).palette;
    const accent = palette[severity].main;

    return {
        alignItems: hasTitle ? 'flex-start' : 'center',
        backgroundColor: mixColor(accent, 22, palette.m3.sheet),
        borderRadius: theme.shape.borderRadius,
        display: 'flex',
        gap: theme.spacing(1.5),
        padding: theme.spacing(1.5, 1.75),

        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(accent, 24, palette.m3.sheet),
        }),
    };
});

const AlertIconBadge = styled(Box, {
    shouldForwardProp: prop => prop !== 'severity',
})<{ severity: AlertSeverity }>(({ severity, theme }) => {
    const palette = (theme.vars || theme).palette;
    const accent = palette[severity].main;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(accent, 16),
        borderRadius: 10,
        color: accent,
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: '1.125rem',
        height: 32,
        justifyContent: 'center',
        marginTop: 2,
        width: 32,

        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(accent, 20),
        }),
    };
});
