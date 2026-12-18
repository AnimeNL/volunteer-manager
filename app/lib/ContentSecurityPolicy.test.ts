// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import {
    buildContentSecurityPolicy, buildReportingEndpointsHeader, generateCspNonce,
    kCspReportEndpointName, kCspReportPath,
} from './ContentSecurityPolicy';

describe('ContentSecurityPolicy', () => {
    it('builds a strict production policy without unsafe-eval or unsafe-inline scripts', () => {
        const policy = buildContentSecurityPolicy({ nonce: 'testNonce123==' });
        const directives = policy.split('; ');

        expect(directives).toContain("default-src 'self'");
        expect(directives).toContain(
            "script-src 'self' 'nonce-testNonce123==' 'strict-dynamic' 'wasm-unsafe-eval'");
        expect(directives).toContain("style-src 'self' 'nonce-testNonce123=='");
        expect(directives).toContain("style-src-elem 'self' 'nonce-testNonce123=='");
        expect(directives).toContain("style-src-attr 'unsafe-inline'");
        expect(directives).toContain("object-src 'none'");
        expect(directives).toContain("base-uri 'self'");
        expect(directives).toContain("form-action 'self'");
        expect(directives).toContain("frame-src 'none'");
        expect(directives).toContain("frame-ancestors 'none'");
        expect(directives).toContain('upgrade-insecure-requests');

        expect(policy).not.toContain("'unsafe-eval'");
        expect(policy).not.toContain('https://analytics.beverloo.com');
        expect(policy).not.toContain('report-to');
        expect(policy).not.toContain('report-uri');
    });

    it('permits unsafe-eval and unsafe-inline styles only in development mode', () => {
        const policy = buildContentSecurityPolicy({
            isDevelopment: true,
            nonce: 'devNonce456==',
        });
        const directives = policy.split('; ');

        expect(directives).toContain(
            "script-src 'self' 'nonce-devNonce456==' 'strict-dynamic' " +
            "'wasm-unsafe-eval' 'unsafe-eval'");
        expect(directives).toContain("style-src 'self' 'unsafe-inline'");
        expect(directives).toContain("style-src-elem 'self' 'unsafe-inline'");
        expect(directives).not.toContain('upgrade-insecure-requests');
    });

    it('gates the analytics origin behind analyticsEnabled', () => {
        const policy = buildContentSecurityPolicy({
            analyticsEnabled: true,
            nonce: 'analyticsNonce==',
        });
        const directives = policy.split('; ');

        expect(directives).toContain(
            "script-src 'self' 'nonce-analyticsNonce==' 'strict-dynamic' " +
            "'wasm-unsafe-eval' https://analytics.beverloo.com");
        expect(directives).toContain("connect-src 'self' https://analytics.beverloo.com");
    });

    it('includes reporting directives and header formatting when reportEndpoint is set', () => {
        const policy = buildContentSecurityPolicy({
            nonce: 'reportNonce==',
            reportEndpoint: kCspReportPath,
        });
        const directives = policy.split('; ');

        expect(directives).toContain(`report-to ${kCspReportEndpointName}`);
        expect(directives).toContain(`report-uri ${kCspReportPath}`);
        expect(buildReportingEndpointsHeader(kCspReportPath)).toBe(
            'csp-endpoint="/api/csp-report"');
    });

    it('rejects malformed nonces that could inject CSP directives', () => {
        expect(() => buildContentSecurityPolicy({ nonce: '' })).toThrow();
        expect(() => buildContentSecurityPolicy({ nonce: 'abc; script-src *' })).toThrow();
        expect(() => buildContentSecurityPolicy({ nonce: "abc' 'unsafe-inline" })).toThrow();
        expect(() => buildContentSecurityPolicy({ nonce: 'abc def' })).toThrow();
    });

    it('generates distinct 128-bit base64 nonces', () => {
        const first = generateCspNonce();
        const second = generateCspNonce();

        expect(first).toHaveLength(24);
        expect(second).toHaveLength(24);
        expect(first).not.toBe(second);
    });
});
