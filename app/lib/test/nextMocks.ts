// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Shared in-memory cookie jar for tests using Next.js `cookies()`.
 */
export const mockCookieJar = new Map<string, { value: string; options: any }>();

/**
 * Minimal Next.js `cookies()` store backed by `mockCookieJar`.
 */
export const mockCookieStore = {
    get: (name: string) => {
        const entry = mockCookieJar.get(name);
        return entry ? { name, value: entry.value } : undefined;
    },
    set: (name: string, value: string, options?: any) => {
        mockCookieJar.set(name, { value, options });
    },
    delete: (name: string) => {
        mockCookieJar.delete(name);
    },
};

let currentHeaders = new Headers();
let currentPathname = '/';

/**
 * Returns the current mocked Next.js request headers.
 */
export function getMockHeaders(): Headers {
    return currentHeaders;
}

/**
 * Replaces the current mocked Next.js request headers.
 */
export function setMockHeaders(init?: HeadersInit): Headers {
    currentHeaders = new Headers(init);
    return currentHeaders;
}

/**
 * Returns the current mocked Next.js pathname for `usePathname()`.
 */
export function getMockPathname(): string {
    return currentPathname;
}

/**
 * Sets the current mocked Next.js pathname for `usePathname()`.
 */
export function setMockPathname(pathname: string): void {
    currentPathname = pathname;
}

export const mockAfter = vi.fn();

/**
 * Awaits and drains all callbacks registered with Next.js `after()` during the current test.
 */
export async function flushAfter(): Promise<void> {
    for (const [ fn ] of mockAfter.mock.calls.splice(0))
        await fn();
}

export const mockRevalidatePath = vi.fn();
export const mockRevalidateTag = vi.fn();
export const mockUpdateTag = vi.fn();

export const mockForbidden = vi.fn();
export const mockNotFound = vi.fn();
export const mockRedirect = vi.fn();
export const mockUnauthorized = vi.fn();

export const mockRouter = {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
};

/**
 * Resets all shared Next.js mock state between tests.
 */
export function resetNextMocks(): void {
    mockCookieJar.clear();
    currentHeaders = new Headers();
    currentPathname = '/';

    mockAfter.mockReset();

    mockRevalidatePath.mockReset();
    mockRevalidateTag.mockReset();
    mockUpdateTag.mockReset();

    mockForbidden.mockReset();
    mockNotFound.mockReset();
    mockRedirect.mockReset();
    mockUnauthorized.mockReset();

    mockRouter.push.mockReset();
    mockRouter.replace.mockReset();
    mockRouter.refresh.mockReset();
    mockRouter.back.mockReset();
    mockRouter.forward.mockReset();
    mockRouter.prefetch.mockReset();
}
