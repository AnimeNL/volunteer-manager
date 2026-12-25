// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import NoPhotographyOutlinedIcon from '@mui/icons-material/NoPhotographyOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import VideocamOffOutlinedIcon from '@mui/icons-material/VideocamOffOutlined';
import { styled } from '@mui/material/styles';

import { IconBadge } from '../components/IconBadge';
import { ScannerViewfinder } from './ScannerViewfinder';
import { getQrDetector } from './createQrDetector';
import { useQrScanner } from './useQrScanner';

import { recordScannedBarcode } from './ScannerActions';

/**
 * Props accepted by the <QrScanner> component.
 */
interface QrScannerProps {
    /**
     * Slug of the active event passed to the scanner Server Action.
     */
    eventSlug: string;
}

/**
 * Last scan feedback shown beneath the viewfinder.
 */
interface ScanFeedback {
    barcode?: string;
    error?: string;
    pending?: boolean;
}

/**
 * Interactive camera QR code scanner with permission-declined and unavailable states, camera and
 * torch controls, and a photo-upload fallback.
 */
export function QrScanner(props: QrScannerProps) {
    const { eventSlug } = props;
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const flashTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const scanSequenceRef = useRef<number>(0);

    const [ feedback, setFeedback ] = useState<ScanFeedback | undefined>();
    const [ flashActive, setFlashActive ] = useState<boolean>(false);

    useEffect(() => () => clearTimeout(flashTimerRef.current), []);

    const handleScan = async (barcode: string) => {
        const sequence = ++scanSequenceRef.current;

        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function')
            navigator.vibrate(50);

        clearTimeout(flashTimerRef.current);
        setFlashActive(true);
        flashTimerRef.current = setTimeout(() => setFlashActive(false), 350);

        setFeedback({ barcode, pending: true });

        let response;
        try {
            response = await recordScannedBarcode(eventSlug, barcode);
        } catch {
            if (sequence !== scanSequenceRef.current)
                return;

            setFeedback({ barcode, error: 'Unable to record the scanned code.' });
            return;
        }

        if (sequence !== scanSequenceRef.current)
            return;

        if (response.success) {
            setFeedback({ barcode });
        } else {
            setFeedback({
                barcode,
                error: response.error ?? 'Unable to record the scanned code.',
            });
        }
    };

    const scanner = useQrScanner({ onScan: handleScan });

    async function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file)
            return;

        try {
            const detector = await getQrDetector();
            const barcode = await detector.detect(file);
            if (barcode)
                void handleScan(barcode);
            else
                setFeedback({ error: 'No QR code was found in the selected image.' });
        } catch {
            setFeedback({ error: 'Unable to read the selected image.' });
        }
    }

    const triggerFilePicker = () => fileInputRef.current?.click();

    const blockedState = scanner.status === 'permission-denied'
        ? {
            description:
                'Camera access was declined. To scan QR codes directly, allow camera access for ' +
                'this site in your browser settings and try again, or scan a QR code from a photo.',
            icon: <NoPhotographyOutlinedIcon fontSize="large" />,
            title: 'Camera permission declined',
        }
        : scanner.status === 'unavailable' || scanner.status === 'error'
            ? {
                description:
                    scanner.errorMessage ??
                    'Unable to access the camera on this device. You can try again or scan a QR ' +
                    'code from a photo.',
                icon: scanner.status === 'unavailable'
                    ? <VideocamOffOutlinedIcon fontSize="large" />
                    : <ErrorOutlinedIcon fontSize="large" />,
                title: scanner.status === 'unavailable'
                    ? 'Camera unavailable'
                    : 'Unable to start scanner',
            }
            : undefined;

    return (
        <>
            <input
                ref={fileInputRef}
                accept="image/*"
                hidden
                onChange={handleFileSelected}
                type="file" />

            <Stack spacing={2} useFlexGap>
                { !!blockedState &&
                    <BlockedStateRoot spacing={2}>
                        <IconBadge size="xl">
                            {blockedState.icon}
                        </IconBadge>
                        <Stack spacing={0.5} sx={{ maxWidth: 380 }}>
                            <Typography variant="subtitle1">
                                {blockedState.title}
                            </Typography>
                            <Typography variant="body2" color="textSecondary">
                                {blockedState.description}
                            </Typography>
                        </Stack>
                        <Stack
                            direction="row"
                            spacing={1}
                            sx={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                            <Button
                                onClick={scanner.retry}
                                size="small"
                                startIcon={ <RefreshIcon fontSize="small" /> }
                                variant="contained">
                                Try again
                            </Button>
                            <Button
                                color="secondary"
                                onClick={triggerFilePicker}
                                size="small"
                                startIcon={ <ImageOutlinedIcon fontSize="small" /> }
                                variant="contained">
                                Scan from photo
                            </Button>
                        </Stack>
                    </BlockedStateRoot> }

                { !blockedState &&
                    <ScannerViewfinder
                        canSwitchCamera={scanner.canSwitchCamera}
                        flashActive={flashActive}
                        hasTorch={scanner.hasTorch}
                        initializing={scanner.status === 'initializing'}
                        onPickPhoto={triggerFilePicker}
                        onSwitchCamera={scanner.switchCamera}
                        onToggleTorch={() => void scanner.toggleTorch()}
                        torchEnabled={scanner.torchEnabled}
                        videoRef={scanner.videoRef} /> }

                { !!feedback?.error &&
                    <Alert severity="error" onClose={() => setFeedback(undefined)}>
                        {feedback.error}
                    </Alert> }

                { !!feedback?.barcode && !feedback.error &&
                    <Alert severity={feedback.pending ? 'info' : 'success'}
                           onClose={() => setFeedback(undefined)}>
                        <Typography component="span" variant="body2">
                            { feedback.pending ? 'Processing code: ' : 'Scanned code: ' }
                        </Typography>
                        <Typography component="span" sx={{ fontFamily: 'monospace' }} variant="body2">
                            {feedback.barcode}
                        </Typography>
                    </Alert> }
            </Stack>
        </>
    );
}

const BlockedStateRoot = styled(Stack)(({ theme }) => ({
    alignItems: 'center',
    backgroundColor: (theme.vars || theme).palette.background.default,
    borderRadius: theme.shape.borderRadius,
    padding: theme.spacing(4, 2.5),
    textAlign: 'center',
}));
