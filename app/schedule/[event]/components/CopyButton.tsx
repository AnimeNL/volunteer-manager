// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import CheckIcon from '@mui/icons-material/Check';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';

import { ActionPillButton } from './ActionPillButton';
import { useScheduleToast } from './ScheduleToastProvider';

/**
 * Duration in milliseconds before the copy confirmation icon reverts.
 */
const kCopiedResetMs = 2000;

/**
 * Props accepted by `<CopyButton>`.
 */
interface CopyButtonProps {
    /**
     * Accessible label shown before copying.
     */
    ariaLabel: string;

    /**
     * Accessible label shown while displaying confirmation. Defaults to `toastMessage`.
     */
    copiedAriaLabel?: string;

    /**
     * Visible button label while displaying confirmation. Defaults to `'Copied'`.
     */
    copiedLabel?: string;

    /**
     * Visible button label before copying. Defaults to `'Copy'`.
     */
    label?: string;

    /**
     * Toast message displayed if clipboard access fails.
     */
    toastError?: string;

    /**
     * Coalescing key passed to `<ScheduleToastProvider>`.
     */
    toastKey: string;

    /**
     * Toast message displayed when copying succeeds.
     */
    toastMessage: string;

    /**
     * Plain-text string written to the clipboard.
     */
    value: string;
}

/**
 * Reusable Material Design 3 pill button that copies `value` to the clipboard with brief tonal
 * checkmark confirmation and toast feedback.
 */
export function CopyButton(props: CopyButtonProps) {
    const {
        ariaLabel,
        copiedAriaLabel,
        copiedLabel = 'Copied',
        label = 'Copy',
        toastError = 'Unable to copy to clipboard.',
        toastKey,
        toastMessage,
        value,
    } = props;

    const { showToast } = useScheduleToast();
    const [ copied, setCopied ] = useState(false);
    const resetTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(() => () => {
        if (resetTimerRef.current !== undefined)
            clearTimeout(resetTimerRef.current);
    }, []);

    async function handleCopy() {
        if (resetTimerRef.current !== undefined) {
            clearTimeout(resetTimerRef.current);
            resetTimerRef.current = undefined;
        }

        try {
            if (!navigator.clipboard)
                throw new Error('Clipboard API unavailable');

            await navigator.clipboard.writeText(value);
            setCopied(true);
            showToast({
                durationMs: 2500,
                key: toastKey,
                message: toastMessage,
                tone: 'success',
            });
            resetTimerRef.current = setTimeout(() => {
                setCopied(false);
                resetTimerRef.current = undefined;
            }, kCopiedResetMs);
        } catch {
            setCopied(false);
            showToast({
                durationMs: 2500,
                key: toastKey,
                message: toastError,
                tone: 'error',
            });
        }
    }

    return (
        <ActionPillButton
            aria-label={copied ? (copiedAriaLabel ?? toastMessage) : ariaLabel}
            onClick={() => void handleCopy()}
            size="small"
            startIcon={
                copied
                    ? <CheckIcon fontSize="small" />
                    : <ContentCopyOutlinedIcon fontSize="small" />
            }
            sx={{ px: 1.5 }}
            tone={copied ? 'success' : 'surface'}>
            {copied ? copiedLabel : label}
        </ActionPillButton>
    );
}
