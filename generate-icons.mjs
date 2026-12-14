// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { access, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

/**
 * Directory containing per-domain launcher icon directories.
 */
const kImagesDirectory = './public/images';

/**
 * Icon sizes to generate from each 512px source icon.
 */
const kAnyIconSizes = [ 512, 256, 192, 144, 96 ];

/**
 * Icon sizes to generate from each 512px maskable source icon.
 */
const kMaskableIconSizes = [ 512, 192 ];

/**
 * Label and colours used for the Option D (curved bottom cap) Beta overlay.
 */
const kBetaOverlayLabel = 'BETA';
const kBetaOverlayBackgroundColour = '#f59e0b';
const kBetaOverlayTextColour = '#111827';
const kBetaOverlayBorderColour = '#111827';

/**
 * Dimensions of the source launcher icons.
 */
const kSourceSize = 512;

/**
 * Returns whether the given `filePath` exists on disk.
 */
async function fileExists(filePath) {
    try {
        await access(filePath);
        return true;
    } catch {
        return false;
    }
}

/**
 * Builds an SVG buffer for the Option D bottom cap overlay at 512x512.
 */
function createBetaOverlaySvg(isMaskable) {
    const capY = isMaskable ? 330 : 344;
    const textY = capY + 72;

    const svg = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${kSourceSize}" height="${kSourceSize}"`,
        `     viewBox="0 0 ${kSourceSize} ${kSourceSize}">`,
        `  <rect x="0" y="${capY}" width="${kSourceSize}" height="${kSourceSize - capY}"`,
        `        fill="${kBetaOverlayBackgroundColour}" />`,
        `  <line x1="0" y1="${capY}" x2="${kSourceSize}" y2="${capY}"`,
        `        stroke="${kBetaOverlayBorderColour}" stroke-width="10" />`,
        `  <text x="256" y="${textY}" text-anchor="middle" fill="${kBetaOverlayTextColour}"`,
        `        font-family="Arial, Helvetica, sans-serif" font-weight="900"`,
        `        font-size="58" letter-spacing="8">${kBetaOverlayLabel}</text>`,
        '</svg>',
    ].join('\n');

    return Buffer.from(svg, 'utf8');
}

/**
 * Composites the Beta overlay onto `baseBuffer`. For standard ("any") icons, the overlay is masked
 * to the base icon's alpha channel so the cap hugs the circular emblem cleanly.
 */
async function applyBetaOverlay(baseBuffer, isMaskable) {
    let overlayBuffer = createBetaOverlaySvg(isMaskable);

    if (!isMaskable) {
        overlayBuffer = await sharp(overlayBuffer)
            .composite([{ input: baseBuffer, blend: 'dest-in' }])
            .png()
            .toBuffer();
    }

    return sharp(baseBuffer)
        .composite([{ input: overlayBuffer }])
        .png()
        .toBuffer();
}

/**
 * Resizes `sourceBuffer` to `size`x`size` and writes the resulting PNG to `outputPath`.
 */
async function writeResizedIcon(sourceBuffer, size, outputPath) {
    const outputBuffer = size === kSourceSize
        ? sourceBuffer
        : await sharp(sourceBuffer).resize(size, size).png().toBuffer();

    await writeFile(outputPath, outputBuffer);
}

/**
 * Generates resized standard and Beta-badged icons for a single domain directory.
 */
async function generateDomainIcons(domainDir, domainName) {
    const anySourcePath = join(domainDir, 'launchericon-512.png');
    const anySourceBuffer = await readFile(anySourcePath);
    const anyBetaBuffer = await applyBetaOverlay(anySourceBuffer, /* isMaskable= */ false);

    let generatedCount = 0;

    for (const size of kAnyIconSizes) {
        if (size !== kSourceSize) {
            await writeResizedIcon(anySourceBuffer, size, join(domainDir, `launchericon-${size}.png`));
            generatedCount++;
        }

        await writeResizedIcon(anyBetaBuffer, size, join(domainDir, `launchericon-beta-${size}.png`));
        generatedCount++;
    }

    const maskableSourcePath = join(domainDir, 'launchericon-maskable-512.png');
    if (await fileExists(maskableSourcePath)) {
        const maskableSourceBuffer = await readFile(maskableSourcePath);
        const maskableBetaBuffer =
            await applyBetaOverlay(maskableSourceBuffer, /* isMaskable= */ true);

        for (const size of kMaskableIconSizes) {
            if (size !== kSourceSize) {
                await writeResizedIcon(
                    maskableSourceBuffer, size,
                    join(domainDir, `launchericon-maskable-${size}.png`));
                generatedCount++;
            }

            await writeResizedIcon(
                maskableBetaBuffer, size,
                join(domainDir, `launchericon-maskable-beta-${size}.png`));
            generatedCount++;
        }
    }

    console.log(`Generated ${generatedCount} icons for ${domainName}`);
}

const entries = await readdir(kImagesDirectory, { withFileTypes: true });
let processedDomains = 0;

for (const entry of entries) {
    if (!entry.isDirectory())
        continue;

    const domainDir = join(kImagesDirectory, entry.name);
    if (!await fileExists(join(domainDir, 'launchericon-512.png')))
        continue;

    await generateDomainIcons(domainDir, entry.name);
    processedDomains++;
}

console.log(`Done: processed ${processedDomains} domain(s).`);
