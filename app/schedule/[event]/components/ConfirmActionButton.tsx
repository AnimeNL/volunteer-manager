// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Button from '@mui/material/Button';

import type { ServerActionResult } from '@lib/serverAction';
import { ActionPillButton } from './ActionPillButton';
import { IconBadge, type IconBadgeTone } from './IconBadge';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';

/**
 * Props accepted by `<ConfirmActionButton>`.
 */
interface ConfirmActionButtonProps {
    action: () => Promise<ServerActionResult>;
    confirmColor: 'error' | 'primary';
    confirmLabel: string;
    disabled?: boolean;
    icon: React.ReactNode;
    iconTone?: IconBadgeTone;
    label: string;
    startIcon?: React.ReactNode;
    title: string;
    variant?: 'contained' | 'pill';
}

/**
 * Shared trigger button and responsive confirmation dialog owning open state and the `<IconBadge>`
 * dialog header used across shift offer, backup cancel, and open-shift claim controls.
 */
export function ConfirmActionButton(props: React.PropsWithChildren<ConfirmActionButtonProps>) {
    const {
        action,
        children,
        confirmColor,
        confirmLabel,
        disabled = false,
        icon,
        iconTone = 'secondary',
        label,
        startIcon,
        title,
        variant = 'pill',
    } = props;

    const [ open, setOpen ] = useState(false);

    return (
        <>
            { variant === 'pill' &&
                <ActionPillButton
                    disabled={disabled}
                    onClick={() => setOpen(true)}
                    size="small"
                    startIcon={startIcon}>
                    {label}
                </ActionPillButton> }
            { variant === 'contained' &&
                <Button
                    disabled={disabled}
                    onClick={() => setOpen(true)}
                    size="small"
                    sx={{ flexShrink: 0, minWidth: 0, px: 1.75 }}
                    variant="contained">
                    {label}
                </Button> }

            <ResponsiveConfirmationDialog
                action={action}
                confirmColor={confirmColor}
                confirmLabel={confirmLabel}
                icon={ <IconBadge size="sm" tone={iconTone}>{icon}</IconBadge> }
                onClose={() => setOpen(false)}
                open={open}
                title={title}>
                {children}
            </ResponsiveConfirmationDialog>
        </>
    );
}
