// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { formatUserAgent, parseUserAgent } from './UserAgent';

describe('UserAgent', () => {
    it('parses common desktop and mobile user agents', () => {
        expect(parseUserAgent(
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
            'Chrome/134.0.0.0 Safari/537.36',
        )).toEqual({
            browser: 'Chrome',
            version: '134',
            os: 'Windows',
        });

        expect(parseUserAgent(
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
            'Chrome/134.0.0.0 Safari/537.36 Edg/134.0.0.0',
        )).toEqual({
            browser: 'Edge',
            version: '134',
            os: 'Windows',
        });

        expect(parseUserAgent(
            'Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0',
        )).toEqual({
            browser: 'Firefox',
            version: '136',
            os: 'Linux',
        });

        expect(parseUserAgent(
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 ' +
            '(KHTML, like Gecko) Version/18.3 Safari/605.1.15',
        )).toEqual({
            browser: 'Safari',
            version: '18',
            os: 'macOS',
        });

        expect(parseUserAgent(
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 ' +
            '(KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1',
        )).toEqual({
            browser: 'Safari',
            version: '18',
            os: 'iOS',
        });

        expect(parseUserAgent(
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 ' +
            '(KHTML, like Gecko) CriOS/134.0.6998.33 Mobile/15E148 Safari/604.1',
        )).toEqual({
            browser: 'Chrome',
            version: '134',
            os: 'iOS',
        });

        expect(parseUserAgent(
            'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 ' +
            '(KHTML, like Gecko) Chrome/134.0.6998.39 Mobile Safari/537.36',
        )).toEqual({
            browser: 'Chrome',
            version: '134',
            os: 'Android',
        });

        expect(parseUserAgent(
            'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 ' +
            '(KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
        )).toEqual({
            browser: 'Chrome',
            version: '134',
            os: 'ChromeOS',
        });

        expect(parseUserAgent(
            'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 ' +
            '(KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
        )).toEqual({
            browser: 'Samsung Internet',
            version: '27',
            os: 'Android',
        });

        expect(parseUserAgent(
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
            '(KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36 OPR/117.0.0.0',
        )).toEqual({
            browser: 'Opera',
            version: '117',
            os: 'Windows',
        });
    });

    it('formats user-agent summaries with graceful fallbacks', () => {
        expect(formatUserAgent(undefined)).toBe('Unknown');
        expect(formatUserAgent('')).toBe('Unknown');
        expect(formatUserAgent(
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 ' +
            '(KHTML, like Gecko) Version/18.3 Safari/605.1.15',
        )).toBe('Safari 18 on macOS');
        expect(formatUserAgent('CustomBot/1.0 (Linux)')).toBe('Unknown browser on Linux');
        expect(formatUserAgent('curl/8.7.1')).toBe('curl/8.7.1');
    });
});
