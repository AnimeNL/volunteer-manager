// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Request header used to pass the per-request CSP nonce from `proxy.ts` to Server Components.
 */
export const kCspNonceHeader = 'x-nonce';

/**
 * Endpoint name referenced by the `Reporting-Endpoints` header and CSP `report-to` directive.
 */
export const kCspReportEndpointName = 'csp-endpoint';

/**
 * Path where browser CSP violation reports are sent.
 */
export const kCspReportPath = '/api/csp-report';

/**
 * Origin of the optional first-party analytics script loaded in `RootLayout`.
 */
const kAnalyticsOrigin = 'https://analytics.beverloo.com';

/**
 * Strict character allowlist for CSP nonces so untrusted values cannot inject directives.
 */
const kValidNoncePattern = /^[A-Za-z0-9+/=_-]+$/;

/**
 * Options controlling how a `Content-Security-Policy` header value is constructed.
 */
export interface ContentSecurityPolicyOptions {
    /**
     * Whether the optional analytics script (`APP_ANALYTICS=1`) is enabled.
     */
    analyticsEnabled?: boolean;

    /**
     * Allowed `frame-ancestors` source expression. Defaults to `'none'`.
     */
    frameAncestors?: "'none'" | "'self'";

    /**
     * Whether the policy is being built for local development (`NODE_ENV === 'development'`).
     */
    isDevelopment?: boolean;

    /**
     * Cryptographic per-request nonce (without the `'nonce-...'` wrapper).
     */
    nonce: string;

    /**
     * Optional relative or absolute endpoint URL where CSP violation reports should be sent.
     */
    reportEndpoint?: string;
}

/**
 * Generates a 128-bit cryptographic nonce encoded as standard base64.
 */
export function generateCspNonce(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);

    return btoa(String.fromCharCode(...bytes));
}

/**
 * Builds a strict, nonce-based `Content-Security-Policy` header value.
 */
export function buildContentSecurityPolicy(options: ContentSecurityPolicyOptions): string {
    if (!kValidNoncePattern.test(options.nonce))
        throw new Error('Invalid CSP nonce: must contain only base64/url-safe characters.');

    const scriptSources = [
        "'self'",
        `'nonce-${options.nonce}'`,
        "'strict-dynamic'",
        "'wasm-unsafe-eval'",
    ];

    const connectSources = [ "'self'" ];

    if (options.analyticsEnabled) {
        scriptSources.push(kAnalyticsOrigin);
        connectSources.push(kAnalyticsOrigin);
    }

    if (options.isDevelopment)
        scriptSources.push("'unsafe-eval'");

    const styleElementSources = [
        "'self'",
        options.isDevelopment ? "'unsafe-inline'" : `'nonce-${options.nonce}'`,
    ];

    const directives = [
        "default-src 'self'",
        `script-src ${scriptSources.join(' ')}`,
        `style-src ${styleElementSources.join(' ')}`,
        `style-src-elem ${styleElementSources.join(' ')}`,
        "style-src-attr 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        `connect-src ${connectSources.join(' ')}`,
        "worker-src 'self'",
        "media-src 'self' blob:",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-src 'none'",
        `frame-ancestors ${options.frameAncestors ?? "'none'"}`,
    ];

    if (!options.isDevelopment)
        directives.push('upgrade-insecure-requests');

    if (options.reportEndpoint) {
        directives.push(`report-to ${kCspReportEndpointName}`);
        directives.push(`report-uri ${options.reportEndpoint}`);
    }

    return directives.join('; ');
}

/**
 * Builds the `Reporting-Endpoints` HTTP header value for CSP violation reporting.
 */
export function buildReportingEndpointsHeader(reportEndpoint: string): string {
    return `${kCspReportEndpointName}="${reportEndpoint}"`;
}
