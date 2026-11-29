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
     * Semantic severity determining the tonal surface tint, leading icon, and title colour.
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
            role={severity === 'error' || severity === 'warning' ? 'alert' : 'status'}
            severity={severity}>
            <Box
                aria-hidden="true"
                sx={{
                    color: `${severity}.main`,
                    display: 'inline-flex',
                    flexShrink: 0,
                    fontSize: '1.125rem',
                    lineHeight: 1,
                    mt: '2px',
                }}>
                {kSeverityIcons[severity]}
            </Box>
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
    shouldForwardProp: prop => prop !== 'severity',
})<{ severity: AlertSeverity }>(({ severity, theme }) => {
    const palette = (theme.vars || theme).palette;
    const accent = palette[severity].main;

    return {
        alignItems: 'flex-start',
        backgroundColor: mixColor(accent, 11, palette.m3.sheet),
        borderRadius: theme.shape.borderRadius,
        display: 'flex',
        gap: theme.spacing(1.25),
        padding: theme.spacing(1.5, 1.75),

        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(accent, 13, palette.m3.sheet),
        }),
    };
});
