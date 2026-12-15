// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Maximum width or height (Full HD) for resized Duty Book photo uploads.
 */
const kMaxFullHdEdgePx = 1920;

/**
 * Output quality used when compressing resized images.
 */
const kOutputQuality = 0.82;

/**
 * Resized image payload ready for Server Action submission.
 */
export interface ResizedPhotoPayload {
    base64: string;
    mimeType: 'image/jpeg' | 'image/webp';
}

function encodeCanvas(
    canvas: HTMLCanvasElement,
    mimeType: 'image/jpeg' | 'image/webp'): Promise<Blob | null>
{
    return new Promise(resolve => {
        canvas.toBlob(blob => resolve(blob), mimeType, kOutputQuality);
    });
}

function blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            if (typeof reader.result !== 'string') {
                reject(new Error('Failed to encode resized photo.'));
                return;
            }
            const commaIndex = reader.result.indexOf(',');
            resolve(commaIndex >= 0 ? reader.result.slice(commaIndex + 1) : reader.result);
        };
        reader.onerror = () => reject(new Error('Failed to read resized photo.'));
        reader.readAsDataURL(blob);
    });
}

/**
 * Resizes `file` in the browser to at most 1920px on its longest edge without upscaling, and
 * re-encodes it as WebP (with JPEG fallback) to keep uploads compact and strip EXIF metadata.
 */
export async function resizeImageToFullHd(file: File): Promise<ResizedPhotoPayload> {
    const bitmap = await createImageBitmap(file);
    try {
        const scale = Math.min(1, kMaxFullHdEdgePx / Math.max(bitmap.width, bitmap.height));
        const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
        const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const context = canvas.getContext('2d');
        if (!context)
            throw new Error('Canvas 2D context is unavailable.');

        context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

        const webpBlob = await encodeCanvas(canvas, 'image/webp');
        if (webpBlob && webpBlob.type === 'image/webp') {
            return {
                base64: await blobToBase64(webpBlob),
                mimeType: 'image/webp',
            };
        }

        const jpegBlob = await encodeCanvas(canvas, 'image/jpeg');
        if (!jpegBlob)
            throw new Error('Unable to encode resized photo.');

        return {
            base64: await blobToBase64(jpegBlob),
            mimeType: 'image/jpeg',
        };
    } finally {
        bitmap.close();
    }
}
