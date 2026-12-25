// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { createContext, useContext } from 'react';

/**
 * Layout variant shared from `<ScheduleList>` to its child row items.
 */
export type ScheduleListVariant = 'conjoined' | 'segmented';

/**
 * Visual state shared across schedule list rows and expandable rows.
 */
export type ScheduleListRowState = 'active' | 'default' | 'muted' | 'past';

/**
 * Context value shared from `<ScheduleList>` to its child rows.
 */
interface ScheduleListContextValue {
    muted: boolean;
    variant: ScheduleListVariant;
}

/**
 * Context providing the enclosing `<ScheduleList>` variant and muting state to child rows without
 * creating a circular import between `ScheduleList` and `ScheduleListRow`.
 */
export const ScheduleListContext = createContext<ScheduleListContextValue>({
    muted: false,
    variant: 'conjoined',
});

/**
 * Returns the layout variant and muting state of the enclosing `<ScheduleList>`.
 */
export function useScheduleListContext(): ScheduleListContextValue {
    return useContext(ScheduleListContext);
}
