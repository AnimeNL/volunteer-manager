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
export type ScheduleListRowState = 'active' | 'default' | 'past';

/**
 * Context providing the enclosing `<ScheduleList>` variant to child rows without creating a
 * circular import between `ScheduleList` and `ScheduleListRow`.
 */
export const ScheduleListVariantContext = createContext<ScheduleListVariant>('conjoined');

/**
 * Returns the layout variant of the enclosing `<ScheduleList>`.
 */
export function useScheduleListVariant(): ScheduleListVariant {
    return useContext(ScheduleListVariantContext);
}
