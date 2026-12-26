// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';

import { type QrDetector, getQrDetector } from './createQrDetector';

const kScanIntervalMs = 180;
const kDuplicateCooldownMs = 2500;

type ScannerStatus = 'initializing' | 'scanning' | 'permission-denied' | 'unavailable' | 'error';

interface ScannerState {
    errorMessage?: string;
    hasTorch: boolean;
    status: ScannerStatus;
    torchEnabled: boolean;
}

const kInitialScannerState: ScannerState = {
    hasTorch: false,
    status: 'initializing',
    torchEnabled: false,
};

const kCameraInUse = {
    message: 'The camera is currently in use by another application.',
    status: 'unavailable' as const,
};
const kNoCamera = {
    message: 'No camera was detected on this device.',
    status: 'unavailable' as const,
};
const kPermissionDenied = { status: 'permission-denied' as const };
const kCameraErrors: Record<string, { message?: string; status: ScannerStatus }> = {
    AbortError: kCameraInUse,
    DevicesNotFoundError: kNoCamera,
    NotAllowedError: kPermissionDenied,
    NotFoundError: kNoCamera,
    NotReadableError: kCameraInUse,
    OverconstrainedError: {
        message: 'The selected camera could not be opened.',
        status: 'unavailable',
    },
    PermissionDeniedError: kPermissionDenied,
    TrackStartError: kCameraInUse,
};

function subscribeVisibility(onStoreChange: () => void): () => void {
    document.addEventListener('visibilitychange', onStoreChange);
    return () => document.removeEventListener('visibilitychange', onStoreChange);
}

function getVisibilitySnapshot(): boolean {
    return document.visibilityState === 'visible';
}

function classifyCameraError(error: unknown): { message?: string; status: ScannerStatus } {
    const name = error instanceof DOMException ? error.name : undefined;
    if (name && Object.hasOwn(kCameraErrors, name))
        return kCameraErrors[name];

    return {
        message: error instanceof Error ? error.message : 'Unable to start the camera.',
        status: 'error',
    };
}

function stopMediaStream(stream: MediaStream | null, video: HTMLVideoElement | null) {
    if (stream) {
        for (const track of stream.getTracks())
            track.stop();
    }
    if (video && video.srcObject === stream)
        video.srcObject = null;
}

async function acquireCameraAndDetector(
    deviceId: string | undefined): Promise<{ detector: QrDetector; stream: MediaStream }>
{
    const videoConstraints: MediaTrackConstraints = {
        height: { ideal: 720 },
        width: { ideal: 1280 },
        ...(deviceId
            ? { deviceId: { exact: deviceId } }
            : { facingMode: { ideal: 'environment' } }),
    };

    const [ streamResult, detectorResult ] = await Promise.allSettled([
        navigator.mediaDevices.getUserMedia({ audio: false, video: videoConstraints }),
        getQrDetector(),
    ]);

    if (streamResult.status === 'rejected')
        throw streamResult.reason;

    if (detectorResult.status === 'rejected') {
        for (const track of streamResult.value.getTracks())
            track.stop();
        throw detectorResult.reason;
    }

    return { detector: detectorResult.value, stream: streamResult.value };
}

function startFramePolling(
    detector: QrDetector,
    onDetect: (barcode: string) => void,
    videoRef: React.RefObject<HTMLVideoElement | null>): () => void
{
    let lastScan = { barcode: '', timestamp: 0 };
    let stopped = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    async function pollFrame() {
        if (stopped)
            return;

        const video = videoRef.current;
        if (video &&
                video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
                video.videoWidth > 0)
        {
            try {
                const rawValue = await detector.detect(video);
                if (!stopped && rawValue) {
                    const now = Date.now();
                    if (rawValue !== lastScan.barcode ||
                            now - lastScan.timestamp >= kDuplicateCooldownMs)
                    {
                        lastScan = { barcode: rawValue, timestamp: now };
                        onDetect(rawValue);
                    }
                }
            } catch {
                // Ignore transient per-frame decode errors and continue polling.
            }
        }

        if (!stopped)
            timerId = setTimeout(pollFrame, kScanIntervalMs);
    }

    timerId = setTimeout(pollFrame, kScanIntervalMs);

    return () => {
        stopped = true;
        if (timerId !== undefined)
            clearTimeout(timerId);
    };
}

/**
 * Manages camera acquisition, QR code detection polling, torch/camera controls, and clean teardown
 * across mobile (Android/iOS) and desktop browsers.
 */
export function useQrScanner(options: { onScan: (barcode: string) => void }) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const failedAttemptRef = useRef<number | null>(null);

    const handleScan = useEffectEvent(options.onScan);

    const [ scannerState, setScannerState ] = useState<ScannerState>(kInitialScannerState);
    const [ videoDevices, setVideoDevices ] = useState<MediaDeviceInfo[]>([]);
    const [ session, setSession ] = useState<{ attempt: number; deviceId?: string }>({
        attempt: 0,
    });
    const pageVisible = useSyncExternalStore(
        subscribeVisibility, getVisibilitySnapshot, () => true);

    useEffect(() => {
        if (!pageVisible || failedAttemptRef.current === session.attempt)
            return;

        failedAttemptRef.current = null;

        const { deviceId } = session;
        let cancelled = false;
        let stopPolling: (() => void) | undefined;

        async function startScanner() {
            if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
                failedAttemptRef.current = session.attempt;
                setScannerState({
                    ...kInitialScannerState,
                    errorMessage:
                        'Camera access is unavailable in this browser or requires a secure ' +
                        '(HTTPS) connection.',
                    status: 'unavailable',
                });
                return;
            }

            let stream: MediaStream;
            let detector: QrDetector;
            try {
                ({ detector, stream } = await acquireCameraAndDetector(deviceId));
            } catch (error) {
                if (cancelled)
                    return;

                failedAttemptRef.current = session.attempt;
                const classified = classifyCameraError(error);
                setScannerState({
                    ...kInitialScannerState,
                    errorMessage: classified.message,
                    status: classified.status,
                });
                return;
            }

            if (cancelled) {
                stopMediaStream(stream, null);
                return;
            }

            streamRef.current = stream;
            const videoTrack = stream.getVideoTracks()[0];
            const supportsTorch = Boolean(
                typeof videoTrack?.getCapabilities === 'function' &&
                (videoTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean })
                    .torch);

            const video = videoRef.current;
            if (video && video.srcObject !== stream) {
                video.srcObject = stream;
                try {
                    await video.play();
                } catch {
                    // Autoplay may already be active or briefly interrupted during route changes.
                }
            }
            if (cancelled) {
                stopMediaStream(stream, videoRef.current);
                streamRef.current = null;
                return;
            }

            setScannerState({ hasTorch: supportsTorch, status: 'scanning', torchEnabled: false });

            if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
                void navigator.mediaDevices.enumerateDevices()
                    .then(devices => {
                        if (!cancelled)
                            setVideoDevices(devices.filter(
                                device => device.kind === 'videoinput' && !!device.deviceId));
                    })
                    .catch(() => {});
            }

            stopPolling = startFramePolling(detector, handleScan, videoRef);
        }

        void startScanner();

        return () => {
            cancelled = true;
            stopPolling?.();
            stopMediaStream(streamRef.current, videoRef.current);
            streamRef.current = null;
        };
    }, [ pageVisible, session ]);

    const restart = (deviceId?: string) => {
        setScannerState(kInitialScannerState);
        setSession(current => ({ attempt: current.attempt + 1, deviceId }));
    };

    const retry = () => restart();

    const switchCamera = () => {
        if (videoDevices.length < 2)
            return;

        const currentTrackId = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
        const currentIndex = videoDevices.findIndex(
            device => device.deviceId === (session.deviceId ?? currentTrackId));
        const nextDevice = videoDevices[(currentIndex + 1) % videoDevices.length];
        if (nextDevice)
            restart(nextDevice.deviceId);
    };

    const toggleTorch = async () => {
        const videoTrack = streamRef.current?.getVideoTracks()[0];
        if (!videoTrack || !scannerState.hasTorch)
            return;

        const nextEnabled = !scannerState.torchEnabled;
        try {
            await videoTrack.applyConstraints({
                advanced: [ { torch: nextEnabled } as MediaTrackConstraintSet ],
            });
            setScannerState(current => ({ ...current, torchEnabled: nextEnabled }));
        } catch {
            // Some devices report torch capability but reject runtime constraint changes.
        }
    };

    return {
        ...scannerState,
        canSwitchCamera: videoDevices.length > 1,
        retry,
        switchCamera,
        toggleTorch,
        videoRef,
    };
}
