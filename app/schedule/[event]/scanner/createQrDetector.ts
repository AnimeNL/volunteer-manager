// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

/** Minimal subset of the W3C Barcode Detection API used by the QR scanner. */
export interface QrDetector {
    detect(source: HTMLVideoElement | ImageBitmap | Blob): Promise<string | undefined>;
}

interface NativeBarcodeDetector {
    detect(source: ImageBitmapSource): Promise<ReadonlyArray<{ rawValue?: string }>>;
}

interface NativeBarcodeDetectorConstructor {
    new (options?: { formats?: string[] }): NativeBarcodeDetector;
    getSupportedFormats(): Promise<string[]>;
}

let cachedDetectorPromise: Promise<QrDetector> | undefined;

const wrapBarcodeDetector = (detector: NativeBarcodeDetector): QrDetector => ({
    async detect(source) {
        return (await detector.detect(source))[0]?.rawValue || undefined;
    },
});

async function createNativeQrDetector(): Promise<QrDetector | undefined> {
    const NativeCtor = (globalThis as { BarcodeDetector?: NativeBarcodeDetectorConstructor })
        .BarcodeDetector;
    if (typeof NativeCtor !== 'function')
        return undefined;

    try {
        const formats = await NativeCtor.getSupportedFormats();
        return formats.includes('qr_code')
            ? wrapBarcodeDetector(new NativeCtor({ formats: [ 'qr_code' ] }))
            : undefined;
    } catch {
        return undefined;
    }
}

async function createPonyfillQrDetector(): Promise<QrDetector> {
    const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
    const wasmUrl = new URL('zxing-wasm/reader/zxing_reader.wasm', import.meta.url).href;
    prepareZXingModule({
        overrides: {
            locateFile: (path: string, prefix: string) =>
                (path.endsWith('.wasm') ? wasmUrl : prefix + path),
        },
    });
    return wrapBarcodeDetector(new BarcodeDetector({ formats: [ 'qr_code' ] }));
}

/**
 * Returns a cached `QrDetector` instance, preferring the browser’s native `BarcodeDetector` API
 * when QR code scanning is supported and falling back to the self-hosted `zxing-wasm` ponyfill.
 */
export function getQrDetector(): Promise<QrDetector> {
    cachedDetectorPromise ??= createNativeQrDetector()
        .then(native => native ?? createPonyfillQrDetector())
        .catch(error => {
            cachedDetectorPromise = undefined;
            throw error;
        });

    return cachedDetectorPromise;
}
