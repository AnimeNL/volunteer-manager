// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { LicenseInfo } from '@mui/x-license';

import { Cache } from './app/lib/cache/Cache';
import {
    getMockHeaders,
    getMockPathname,
    mockAfter,
    mockCacheLife,
    mockCacheTag,
    mockCookieStore,
    mockForbidden,
    mockNotFound,
    mockRedirect,
    mockRevalidatePath,
    mockRevalidateTag,
    mockRouter,
    mockUnauthorized,
    mockUpdateTag,
    resetNextMocks,
} from './app/lib/test/nextMocks';

if (typeof window !== 'undefined') {
    if (process.env.NEXT_PUBLIC_MUI_LICENSE_KEY)
        LicenseInfo.setLicenseKey(process.env.NEXT_PUBLIC_MUI_LICENSE_KEY);

    const originalGetComputedStyle = window.getComputedStyle;
    window.getComputedStyle = function (elt, ...args) {
        let style: CSSStyleDeclaration;
        try {
            style = originalGetComputedStyle.call(this, elt, ...args);
        } catch {
            return new Proxy({}, {
                get(target, prop) {
                    if (prop === 'getPropertyValue') {
                        return () => '';
                    }
                    return '';
                }
            }) as any;
        }

        return new Proxy(style, {
            get(target, prop, receiver) {
                try {
                    const value = Reflect.get(target, prop, receiver);
                    if (typeof value === 'function') {
                        return value.bind(target);
                    }
                    return value;
                } catch {
                    if (prop === 'getPropertyValue') {
                        return () => '';
                    }
                    return '';
                }
            }
        });
    };

    // Workaround for a bug introduced in jsdom 30.1.0: when a focused element is removed from the
    // DOM, jsdom internally tracks the viewport as the Document. However, subsequent focus events
    // erroneously pass this Document as event.relatedTarget (violating W3C UI Events specs where
    // relatedTarget must be an Element or null). Material UI's <FocusTrap> stores relatedTarget to
    // restore focus on unmount and calls .focus() on it, throwing because Document.focus does not
    // exist. Normalizing Document to null restores standard browser behavior.
    const originalRelatedTarget =
        Object.getOwnPropertyDescriptor(window.FocusEvent.prototype, 'relatedTarget')?.get;
    if (originalRelatedTarget) {
        Object.defineProperty(window.FocusEvent.prototype, 'relatedTarget', {
            get() {
                const target = originalRelatedTarget.call(this);
                return target instanceof Document ? null : target;
            },
            configurable: true,
            enumerable: true,
        });
    }
}

vi.mock('next/navigation', () => {
    class HTTPAccessFallbackError extends Error {
        digest: string;
        constructor(status: number) {
            super(`NEXT_HTTP_ERROR_FALLBACK;${status}`);
            this.digest = `NEXT_HTTP_ERROR_FALLBACK;${status}`;
        }
    }

    class RedirectError extends Error {
        digest: string;
        constructor(url: string) {
            super(`NEXT_REDIRECT;replace;${url};307;`);
            this.digest = `NEXT_REDIRECT;replace;${url};307;`;
        }
    }

    return {
        useRouter: () => mockRouter,
        usePathname: () => getMockPathname(),
        useSearchParams: () => new URLSearchParams(),
        useParams: () => ({}),
        unauthorized: () => {
            mockUnauthorized();
            throw new HTTPAccessFallbackError(401);
        },
        forbidden: () => {
            mockForbidden();
            throw new HTTPAccessFallbackError(403);
        },
        notFound: () => {
            mockNotFound();
            throw new HTTPAccessFallbackError(404);
        },
        redirect: (url: string) => {
            mockRedirect(url);
            throw new RedirectError(url);
        },
        unstable_rethrow: (error: unknown) => {
            if (error instanceof HTTPAccessFallbackError || error instanceof RedirectError)
                throw error;
        },
    };
});

vi.mock('next/headers', () => ({
    cookies: async () => mockCookieStore,
    headers: async () => getMockHeaders(),
}));

vi.mock('next/server', async importOriginal => {
    const actual = await importOriginal<typeof import('next/server')>();
    return {
        ...actual,
        after: (...args: unknown[]) => mockAfter(...args),
    };
});

vi.mock('next/cache', async importOriginal => {
    const actual = await importOriginal<typeof import('next/cache')>();
    return {
        ...actual,
        cacheLife: (...args: unknown[]) => mockCacheLife(...args),
        cacheTag: (...args: unknown[]) => mockCacheTag(...args),
        revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
        revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
        updateTag: (...args: unknown[]) => mockUpdateTag(...args),
    };
});

vi.mock('mariadb', () => ({
    createPool: () => {
        throw new Error('Unexpected MariaDB pool creation in tests; call useMockConnection()');
    },
}));

vi.mock('server-only', () => {
    return {};
});

vi.mock('./app/components/Markdown', () => ({
    Markdown: (props: any) => props.content,
}));

afterEach(() => {
    resetNextMocks();
    for (const cache of Cache.getAll())
        cache.clear();
});
