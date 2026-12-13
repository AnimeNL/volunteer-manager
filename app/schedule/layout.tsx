// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Opt the schedule portal subtree (including event-less redirect routes) out of Cache Components
 * instant-navigation validation.
 */
export const instant = false;

/**
 * Pass-through layout for the `app/schedule2/` subtree.
 */
export default function ScheduleRootLayout(props: LayoutProps<'/schedule2'>) {
    return props.children;
}
