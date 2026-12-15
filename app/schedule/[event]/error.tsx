// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect } from 'react';

import { ScheduleErrorCard } from './components/ScheduleErrorCard';

/**
 * Error boundary rendered when an unhandled runtime error occurs within an event schedule route.
 * Wraps pages inside `[event]/layout.tsx` without intercepting `notFound()`, `forbidden()`, or
 * `unauthorized()` boundaries.
 */
export default function ScheduleErrorPage({
    error,
    retry,
}: {
    error: unknown;
    retry: () => void;
}) {
    useEffect(() => {
        console.error(error);
    }, [ error ]);

    return (
        <ScheduleErrorCard
            statusCode={500}
            title="Something went wrong"
            description={
                'An unexpected error occurred while loading this page. Please try again in a ' +
                'moment.'
            }
            onRetry={retry} />
    );
}
