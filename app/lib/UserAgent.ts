// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Parsed browser and operating system information extracted from a `User-Agent` header.
 */
export interface ParsedUserAgent {
    browser?: string;
    version?: string;
    os?: string;
}

const kOsRules: readonly [ name: string, pattern: RegExp ][] = [
    [ 'Windows', /Windows NT|Win(?:32|64)/ ],
    [ 'iOS', /iPhone|iPad|iPod/ ],
    [ 'Android', /Android/ ],
    [ 'ChromeOS', /CrOS/ ],
    [ 'macOS', /Mac OS X|Macintosh/ ],
    [ 'Linux', /Linux|X11/ ],
];

const kBrowserRules: readonly [ name: string, pattern: RegExp ][] = [
    [ 'Edge', /Edg(?:A|iOS)?\/(\d+)/ ],
    [ 'Opera', /(?:OPR|Opera)\/(\d+)/ ],
    [ 'Samsung Internet', /SamsungBrowser\/(\d+)/ ],
    [ 'Firefox', /(?:Firefox|FxiOS)\/(\d+)/ ],
    [ 'Chrome', /(?:Chrome|CriOS)\/(\d+)/ ],
    [ 'Safari', /Version\/(\d+).+Safari\/|Safari\/(\d+)/ ],
];

/**
 * Extracts the browser name, major version, and operating system from a raw `userAgent` string.
 */
export function parseUserAgent(userAgent: string): ParsedUserAgent {
    let os: string | undefined;
    for (const [ name, pattern ] of kOsRules) {
        if (pattern.test(userAgent)) {
            os = name;
            break;
        }
    }

    let browser: string | undefined;
    let version: string | undefined;
    for (const [ name, pattern ] of kBrowserRules) {
        const match = pattern.exec(userAgent);
        if (match) {
            browser = name;
            version = match[1] ?? match[2];
            break;
        }
    }

    return { browser, version, os };
}

/**
 * Formats a raw `User-Agent` string into a human-readable browser and operating system summary,
 * falling back to the raw string (or "Unknown") when parsing does not yield useful information.
 */
export function formatUserAgent(userAgent?: string): string {
    if (!userAgent)
        return 'Unknown';

    const { browser, version, os } = parseUserAgent(userAgent);
    const browserLabel = browser ? (version ? `${browser} ${version}` : browser) : undefined;

    if (browserLabel && os)
        return `${browserLabel} on ${os}`;
    if (browserLabel)
        return browserLabel;
    if (os)
        return `Unknown browser on ${os}`;

    return userAgent;
}
