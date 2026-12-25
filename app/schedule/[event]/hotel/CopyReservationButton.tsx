// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import Button from '@mui/material/Button';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';

import { mixColor } from '../lib/scheduleStyles';
import { useScheduleToast } from '../components/ScheduleToastProvider';

/**
 * Duration in milliseconds before the copy confirmation icon reverts.
 */
const kCopiedResetMs = 2000;

/**
 * Props accepted by `<CopyReservationButton>`.
 */
interface CopyReservationButtonProps {
    reservation: string;
}

/**
 * Compact tonal pill button allowing a volunteer to copy their hotel reservation number with
 * brief visual and snackbar confirmation.
 */
export function CopyReservationButton(props: CopyReservationButtonProps) {
    const { reservation } = props;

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

            await navigator.clipboard.writeText(reservation);
            setCopied(true);
            showToast({
                durationMs: 2500,
                key: 'hotel-copy-reservation',
                message: 'Reservation number copied',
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
                key: 'hotel-copy-reservation',
                message: 'Unable to copy reservation number.',
                tone: 'error',
            });
        }
    }

    const label = copied ? 'Copied' : 'Copy';

    return (
        <Button
            aria-label={copied ? 'Reservation number copied' : 'Copy reservation number'}
            onClick={() => void handleCopy()}
            size="small"
            startIcon={
                copied
                    ? <CheckIcon fontSize="small" />
                    : <ContentCopyOutlinedIcon fontSize="small" />
            }
            sx={theme => {
                const palette = (theme.vars || theme).palette;
                return {
                    ...theme.typography.caption,
                    bgcolor: copied
                        ? mixColor(palette.success.main, 16, palette.m3.sheet)
                        : palette.m3.sheet,
                    color: copied ? palette.success.main : palette.text.primary,
                    fontWeight: 500,
                    minWidth: 0,
                    px: 1.5,
                    py: 0.375,
                    '&:hover': {
                        bgcolor: copied
                            ? mixColor(palette.success.main, 22, palette.m3.sheet)
                            : mixColor(palette.text.primary, 6, palette.m3.sheet),
                    },
                };
            }}>
            {label}
        </Button>
    );
}
