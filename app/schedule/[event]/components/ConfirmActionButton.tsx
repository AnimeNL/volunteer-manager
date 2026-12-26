// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Button from '@mui/material/Button';

import type { ServerActionResult } from '@lib/serverAction';
import { ActionPillButton, type ActionPillTone } from './ActionPillButton';
import { IconBadge, type IconBadgeTone } from './IconBadge';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';
import { useScheduleToast } from './ScheduleToastProvider';

/**
 * Props accepted by `<ConfirmActionButton>`.
 */
interface ConfirmActionButtonProps {
    action: () => Promise<ServerActionResult>;
    color?: 'error' | 'primary' | 'secondary' | 'warning';
    confirmColor: 'error' | 'primary';
    confirmLabel: string;
    disabled?: boolean;
    icon: React.ReactNode;
    iconTone?: IconBadgeTone;
    label: string;
    pillTone?: ActionPillTone;
    renderTrigger?: (onClick: () => void) => React.ReactNode;
    size?: 'medium' | 'small';
    startIcon?: React.ReactNode;
    successToast?: { key?: string; message: string };
    title: string;
    variant?: 'contained' | 'pill' | 'text';
}

/**
 * Shared trigger button and responsive confirmation dialog owning open state and the `<IconBadge>`
 * dialog header used across shift offer, backup cancel, and open-shift claim controls.
 */
export function ConfirmActionButton(props: React.PropsWithChildren<ConfirmActionButtonProps>) {
    const {
        action, children, color, confirmColor, confirmLabel, disabled = false, icon,
        iconTone = 'secondary', label, pillTone, renderTrigger, size = 'small', startIcon,
        successToast, title, variant = 'pill',
    } = props;

    const { showToast } = useScheduleToast();
    const [ open, setOpen ] = useState(false);

    async function handleAction(): Promise<ServerActionResult> {
        const response = await action();
        if (response.success && successToast) {
            showToast({
                durationMs: 2500,
                key: successToast.key,
                message: successToast.message,
                tone: 'success',
            });
        }

        return response;
    }

    const openDialog = () => setOpen(true);

    return (
        <>
            { !!renderTrigger && renderTrigger(openDialog) }
            { !renderTrigger && variant === 'pill' &&
                <ActionPillButton
                    disabled={disabled}
                    onClick={openDialog}
                    size="small"
                    startIcon={startIcon}
                    tone={pillTone}>
                    {label}
                </ActionPillButton> }
            { !renderTrigger && (variant === 'contained' || variant === 'text') &&
                <Button
                    color={color}
                    disabled={disabled}
                    onClick={openDialog}
                    size={size}
                    sx={variant === 'contained'
                        ? { flexShrink: 0, minWidth: 0, px: 1.75 }
                        : undefined}
                    variant={variant}>
                    {label}
                </Button> }

            <ResponsiveConfirmationDialog
                action={handleAction}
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
