// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { StatusIcon } from '../components/ScheduleRowPrimitives';

/**
 * Props accepted by the `<RestrictedBadge>` component.
 */
interface RestrictedBadgeProps {
    /**
     * Icon rendered inside the badge (e.g. a lock or visibility-off icon).
     */
    icon: React.ReactNode;

    /**
     * Whether to dim the icon-only badge (e.g. for past or finished rows).
     */
    muted?: boolean;

    /**
     * Optional horizontal margin applied to the badge in MUI spacing units.
     */
    mx?: number;

    /**
     * Tooltip text and accessible label describing the restriction.
     */
    title: string;
}

/**
 * Warm-amber restriction indicator rendered as a subtle inline icon wrapped in a MUI `<Tooltip>`.
 */
export function RestrictedBadge(props: RestrictedBadgeProps) {
    return <StatusIcon {...props} tone="warning" />;
}
