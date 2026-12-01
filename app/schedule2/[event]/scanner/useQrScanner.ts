// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { type QrDetector, getQrDetector } from './createQrDetector';

/**
 * Interval between consecutive QR frame detection attempts, in milliseconds.
 */
const kScanIntervalMs = 180;

/**
 * Duration during which duplicate scans of the same barcode are suppressed, in milliseconds.
 */
const kDuplicateCooldownMs = 2500;

/**
 * Lifecycle state of the camera-based QR scanner.
 */
type ScannerStatus =
    'initializing' | 'scanning' | 'permission-denied' | 'unavailable' | 'error';

/**
 * Options accepted by the `useQrScanner` hook.
 */
interface UseQrScannerOptions {
    /**
     * Callback invoked whenever a new (non-duplicate) QR code value is decoded.
     */
    onScan: (barcode: string) => void;
}

/**
 * Return value of the `useQrScanner` hook.
 */
interface UseQrScannerResult {
    canSwitchCamera: boolean;
    errorMessage?: string;
    hasTorch: boolean;
    retry: () => void;
    scanFile: (file: File) => Promise<string | undefined>;
    status: ScannerStatus;
    switchCamera: () => void;
    toggleTorch: () => Promise<void>;
    torchEnabled: boolean;
    videoRef: React.RefObject<HTMLVideoElement | null>;
}

/**
 * Maps a `getUserMedia()` error to a user-facing `ScannerStatus` and optional message.
 */
function classifyCameraError(error: unknown): { message?: string; status: ScannerStatus } {
    const name = error instanceof DOMException ? error.name : undefined;
    switch (name) {
        case 'NotAllowedError':
        case 'PermissionDeniedError':
            return { status: 'permission-denied' };

        case 'NotFoundError':
        case 'DevicesNotFoundError':
            return {
                message: 'No camera was detected on this device.',
                status: 'unavailable',
            };

        case 'NotReadableError':
        case 'TrackStartError':
        case 'AbortError':
            return {
                message: 'The camera is currently in use by another application.',
                status: 'unavailable',
            };

        case 'OverconstrainedError':
            return {
                message: 'The selected camera could not be opened.',
                status: 'unavailable',
            };

        default:
            return {
                message: error instanceof Error
                    ? error.message
                    : 'Unable to start the camera.',
                status: 'error',
            };
    }
}

/**
 * Stops every media track in `stream` and detaches it from `video`.
 */
function stopMediaStream(stream: MediaStream | null, video: HTMLVideoElement | null) {
    if (stream) {
        for (const track of stream.getTracks())
            track.stop();
    }
    if (video && video.srcObject === stream)
        video.srcObject = null;
}

/**
 * Returns whether `track` advertises torch (flashlight) support via `getCapabilities()`.
 */
function trackSupportsTorch(track: MediaStreamTrack | undefined): boolean {
    if (!track || typeof track.getCapabilities !== 'function')
        return false;

    const capabilities = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
    return Boolean(capabilities.torch);
}

/**
 * Acquires a video-only camera stream and initializes the QR detector in parallel.
 */
async function acquireCameraAndDetector(
    deviceId: string | undefined): Promise<{ detector: QrDetector; stream: MediaStream }>
{
    const videoConstraints: MediaTrackConstraints = deviceId
        ? { deviceId: { exact: deviceId } }
        : { facingMode: { ideal: 'environment' } };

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

/**
 * Attaches `stream` to `video` and starts playback, tolerating autoplay interruptions.
 */
async function attachStreamToVideo(video: HTMLVideoElement | null, stream: MediaStream) {
    if (!video)
        return;

    video.srcObject = stream;
    try {
        await video.play();
    } catch {
        // Autoplay may already be active or briefly interrupted during route changes.
    }
}

/**
 * Enumerates available video input devices after camera permission has been granted.
 */
async function listVideoInputs(): Promise<MediaDeviceInfo[]> {
    if (typeof navigator.mediaDevices.enumerateDevices !== 'function')
        return [];

    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        return devices.filter(device => device.kind === 'videoinput' && Boolean(device.deviceId));
    } catch {
        return [];
    }
}

/**
 * Polls `videoRef` on a fixed interval for QR codes, suppressing duplicate hits during the
 * cooldown window. Returns a cleanup callback that halts polling.
 */
function startFramePolling(options: {
    detector: QrDetector;
    lastScanRef: React.RefObject<{ barcode: string; timestamp: number }>;
    onDetect: (barcode: string) => void;
    videoRef: React.RefObject<HTMLVideoElement | null>;
}): () => void {
    const { detector, lastScanRef, onDetect, videoRef } = options;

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
                    const previous = lastScanRef.current;
                    if (rawValue !== previous.barcode ||
                            now - previous.timestamp >= kDuplicateCooldownMs)
                    {
                        lastScanRef.current = { barcode: rawValue, timestamp: now };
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
export function useQrScanner(options: UseQrScannerOptions): UseQrScannerResult {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const onScanRef = useRef(options.onScan);

    useEffect(() => {
        onScanRef.current = options.onScan;
    }, [ options.onScan ]);

    const lastScanRef = useRef<{ barcode: string; timestamp: number }>({
        barcode: '',
        timestamp: 0,
    });

    const [ scannerState, setScannerState ] = useState<{
        errorMessage?: string;
        hasTorch: boolean;
        status: ScannerStatus;
        torchEnabled: boolean;
    }>({
        hasTorch: false,
        status: 'initializing',
        torchEnabled: false,
    });
    const [ videoDevices, setVideoDevices ] = useState<MediaDeviceInfo[]>([]);
    const [ session, setSession ] = useState<{ attempt: number; deviceId?: string }>({
        attempt: 0,
    });
    const [ pageVisible, setPageVisible ] = useState<boolean>(
        () => (typeof document === 'undefined' ? true : document.visibilityState === 'visible'));

    useEffect(() => {
        function handleVisibilityChange() {
            const visible = document.visibilityState === 'visible';
            setPageVisible(visible);
            if (!visible) {
                setScannerState({
                    hasTorch: false,
                    status: 'initializing',
                    torchEnabled: false,
                });
            }
        }

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, []);

    useEffect(() => {
        if (!pageVisible)
            return;

        const { deviceId } = session;
        let cancelled = false;
        let stopPolling: (() => void) | undefined;

        async function startScanner() {
            setScannerState({
                hasTorch: false,
                status: 'initializing',
                torchEnabled: false,
            });

            if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
                setScannerState({
                    errorMessage:
                        'Camera access is unavailable in this browser or requires a secure ' +
                        '(HTTPS) connection.',
                    hasTorch: false,
                    status: 'unavailable',
                    torchEnabled: false,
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

                const classified = classifyCameraError(error);
                setScannerState({
                    errorMessage: classified.message,
                    hasTorch: false,
                    status: classified.status,
                    torchEnabled: false,
                });
                return;
            }

            if (cancelled) {
                stopMediaStream(stream, null);
                return;
            }

            streamRef.current = stream;
            const supportsTorch = trackSupportsTorch(stream.getVideoTracks()[0]);

            await attachStreamToVideo(videoRef.current, stream);
            if (cancelled) {
                stopMediaStream(stream, videoRef.current);
                streamRef.current = null;
                return;
            }

            setScannerState({
                hasTorch: supportsTorch,
                status: 'scanning',
                torchEnabled: false,
            });

            void listVideoInputs().then(devices => {
                if (!cancelled)
                    setVideoDevices(devices);
            });

            stopPolling = startFramePolling({
                detector,
                lastScanRef,
                onDetect: barcode => onScanRef.current(barcode),
                videoRef,
            });
        }

        void startScanner();

        return () => {
            cancelled = true;
            stopPolling?.();
            stopMediaStream(streamRef.current, videoRef.current);
            streamRef.current = null;
        };
    }, [ pageVisible, session ]);

    const retry = useCallback(() => {
        setSession(current => ({ attempt: current.attempt + 1 }));
    }, []);

    const switchCamera = useCallback(() => {
        if (videoDevices.length < 2)
            return;

        const currentTrackId = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
        const currentIndex = videoDevices.findIndex(
            device => device.deviceId === (session.deviceId ?? currentTrackId));
        const nextDevice = videoDevices[(currentIndex + 1) % videoDevices.length];

        if (nextDevice) {
            setSession(current => ({
                attempt: current.attempt + 1,
                deviceId: nextDevice.deviceId,
            }));
        }
    }, [ session.deviceId, videoDevices ]);

    const toggleTorch = useCallback(async () => {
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
    }, [ scannerState.hasTorch, scannerState.torchEnabled ]);

    const scanFile = useCallback(async (file: File): Promise<string | undefined> => {
        const detector = await getQrDetector();
        const barcode = await detector.detect(file);
        if (barcode)
            onScanRef.current(barcode);

        return barcode;
    }, []);

    return {
        canSwitchCamera: videoDevices.length > 1,
        errorMessage: scannerState.errorMessage,
        hasTorch: scannerState.hasTorch,
        retry,
        scanFile,
        status: scannerState.status,
        switchCamera,
        toggleTorch,
        torchEnabled: scannerState.torchEnabled,
        videoRef,
    };
}
