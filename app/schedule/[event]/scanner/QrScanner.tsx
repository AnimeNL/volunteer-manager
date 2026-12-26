// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CameraswitchOutlinedIcon from '@mui/icons-material/CameraswitchOutlined';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import FlashlightOffOutlinedIcon from '@mui/icons-material/FlashlightOffOutlined';
import FlashlightOnOutlinedIcon from '@mui/icons-material/FlashlightOnOutlined';
import IconButton from '@mui/material/IconButton';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import NoPhotographyOutlinedIcon from '@mui/icons-material/NoPhotographyOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import VideocamOffOutlinedIcon from '@mui/icons-material/VideocamOffOutlined';
import { styled } from '@mui/material/styles';

import { EmptyStateCard } from '../components/EmptyStateCard';
import { getQrDetector } from './createQrDetector';
import { mixColor } from '../lib/scheduleStyles';
import { useQrScanner } from './useQrScanner';

import { recordScannedBarcode } from './ScannerActions';

interface QrScannerProps {
    eventSlug: string;
}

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

        if (response.success)
            setFeedback({ barcode });
        else
            setFeedback({ barcode, error: response.error ?? 'Unable to record the scanned code.' });
    };

    const scanner = useQrScanner({ onScan: handleScan });

    async function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file)
            return;

        try {
            const barcode = await (await getQrDetector()).detect(file);
            if (barcode)
                void handleScan(barcode);
            else
                setFeedback({ error: 'No QR code was found in the selected image.' });
        } catch {
            setFeedback({ error: 'Unable to read the selected image.' });
        }
    }

    const triggerFilePicker = () => fileInputRef.current?.click();
    const initializing = scanner.status === 'initializing';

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
            <input ref={fileInputRef} accept="image/*" hidden onChange={handleFileSelected}
                   type="file" />

            { !!blockedState &&
                <EmptyStateCard
                    action={
                        <Stack direction="row" spacing={1} useFlexGap
                               sx={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                            <Button onClick={scanner.retry} size="small" variant="contained"
                                    startIcon={ <RefreshIcon fontSize="small" /> }>
                                Try again
                            </Button>
                            <Button color="secondary" onClick={triggerFilePicker} size="small"
                                    startIcon={ <ImageOutlinedIcon fontSize="small" /> }
                                    variant="contained">
                                Scan from photo
                            </Button>
                        </Stack>
                    }
                    description={blockedState.description} icon={blockedState.icon}
                    title={blockedState.title}
                    tone={scanner.status === 'error' ? 'error' : 'warning'} /> }

            { !blockedState &&
                <Card>
                    <CardContent>
                        <Stack spacing={2} useFlexGap>
                            <Box sx={{
                                aspectRatio: { xs: '1 / 1', sm: '4 / 3' },
                                bgcolor: 'common.black',
                                borderRadius: 1,
                                maxHeight: 440,
                                overflow: 'hidden',
                                position: 'relative',
                                width: '100%',
                            }}>
                                <Box component="video" ref={scanner.videoRef} autoPlay muted
                                     playsInline sx={{
                                         display: 'block',
                                         height: '100%',
                                         objectFit: 'cover',
                                         width: '100%',
                                     }} />

                                { initializing &&
                                    <InitializingOverlay>
                                        <CircularProgress color="inherit" size={32} />
                                    </InitializingOverlay> }

                                { !initializing &&
                                    <>
                                        <ReticleFrame active={flashActive} aria-hidden="true" />
                                        <Stack direction="row" spacing={1} sx={{
                                            bottom: 12,
                                            position: 'absolute',
                                            right: 12,
                                            zIndex: 1,
                                        }}>
                                            { scanner.hasTorch &&
                                                <OverlayIconButton
                                                    aria-label={scanner.torchEnabled
                                                        ? 'Turn off torch'
                                                        : 'Turn on torch'}
                                                    aria-pressed={scanner.torchEnabled}
                                                    onClick={() => void scanner.toggleTorch()}
                                                    size="small">
                                                    { scanner.torchEnabled &&
                                                        <FlashlightOffOutlinedIcon
                                                            fontSize="small" /> }
                                                    { !scanner.torchEnabled &&
                                                        <FlashlightOnOutlinedIcon
                                                            fontSize="small" /> }
                                                </OverlayIconButton> }
                                            { scanner.canSwitchCamera &&
                                                <OverlayIconButton aria-label="Switch camera"
                                                                   onClick={scanner.switchCamera}
                                                                   size="small">
                                                    <CameraswitchOutlinedIcon fontSize="small" />
                                                </OverlayIconButton> }
                                            <OverlayIconButton aria-label="Scan from photo"
                                                               onClick={triggerFilePicker}
                                                               size="small">
                                                <ImageOutlinedIcon fontSize="small" />
                                            </OverlayIconButton>
                                        </Stack>
                                    </> }
                            </Box>

                            { !!feedback?.error &&
                                <Alert severity="error" onClose={() => setFeedback(undefined)}>
                                    {feedback.error}
                                </Alert> }

                            { !!feedback?.barcode && !feedback.error &&
                                <Alert severity={feedback.pending ? 'info' : 'success'}
                                       onClose={() => setFeedback(undefined)}>
                                    <Typography component="span" variant="body2">
                                        {feedback.pending ? 'Processing code: ' : 'Scanned code: '}
                                    </Typography>
                                    <Typography component="span" variant="body2"
                                                sx={{ fontFamily: 'monospace' }}>
                                        {feedback.barcode}
                                    </Typography>
                                </Alert> }
                        </Stack>
                    </CardContent>
                </Card> }
        </>
    );
}

const InitializingOverlay = styled(Stack)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.common.black, 45),
        color: palette.common.white,
        inset: 0,
        justifyContent: 'center',
        position: 'absolute',
    };
});

const ReticleFrame = styled(Box, {
    shouldForwardProp: prop => prop !== 'active',
})<{ active: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        border: `2px solid ${mixColor(palette.common.white, 72)}`,
        borderRadius: theme.spacing(2),
        boxShadow: `0 0 0 9999px ${mixColor(palette.common.black, 28)}`,
        height: '62%',
        left: '50%',
        maxHeight: 240,
        maxWidth: 240,
        pointerEvents: 'none',
        position: 'absolute',
        top: '50%',
        transform: 'translate(-50%, -50%)',
        transition: theme.transitions.create('border-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '62%',
        variants: [ { props: { active: true }, style: { borderColor: palette.primary.main } } ],
    };
});

const OverlayIconButton = styled(IconButton)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.common.black, 56),
        color: palette.common.white,
        padding: theme.spacing(1),
        '&:hover': { backgroundColor: mixColor(palette.common.black, 76) },
    };
});
