// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CloseIcon from '@mui/icons-material/Close';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import IconButton from '@mui/material/IconButton';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { styled } from '@mui/material/styles';

import { IconBadge } from './IconBadge';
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
     * Optional callback rendering a trailing dismiss button when provided.
     */
    onClose?: () => void;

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
    error: <ErrorOutlineOutlinedIcon fontSize="small" />,
    info: <InfoOutlinedIcon fontSize="small" />,
    success: <CheckCircleOutlinedIcon fontSize="small" />,
    warning: <WarningAmberOutlinedIcon fontSize="small" />,
};

/**
 * Shared borderless Material Design 3 tonal alert surface for the schedule portal.
 */
export function Alert(props: React.PropsWithChildren<AlertProps>) {
    const { children, onClose, severity, title } = props;

    return (
        <AlertRoot
            direction="row"
            hasTitle={!!title}
            role={severity === 'error' || severity === 'warning' ? 'alert' : 'status'}
            severity={severity}
            spacing={1.5}>
            <IconBadge size="sm" tone={severity}>
                {kSeverityIcons[severity]}
            </IconBadge>
            <Stack spacing={0.25} sx={{ flex: '1 1 auto', minWidth: 0 }}>
                { !!title &&
                    <Typography component="div" variant="subtitle2" color={severity}>
                        {title}
                    </Typography> }
                <Typography component="div" variant="body2" color="textPrimary">
                    {children}
                </Typography>
            </Stack>
            { onClose &&
                <IconButton
                    aria-label="Dismiss"
                    onClick={onClose}
                    size="small"
                    sx={{ color: 'text.secondary', flexShrink: 0, mr: -0.5 }}>
                    <CloseIcon fontSize="small" />
                </IconButton> }
        </AlertRoot>
    );
}

const AlertRoot = styled(Stack, {
    shouldForwardProp: prop => prop !== 'hasTitle' && prop !== 'severity',
})<{ hasTitle: boolean; severity: AlertSeverity }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const severities: AlertSeverity[] = [ 'error', 'info', 'success', 'warning' ];

    return {
        alignItems: 'center',
        borderRadius: theme.shape.borderRadius,
        padding: theme.spacing(1.5),

        variants: [
            {
                props: { hasTitle: true },
                style: { alignItems: 'flex-start' },
            },
            ...severities.map(severity => ({
                props: { severity },
                style: {
                    backgroundColor: mixColor(palette[severity].main, 22, palette.m3.sheet),
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette[severity].main, 24, palette.m3.sheet),
                    }),
                },
            })),
        ],
    };
});
