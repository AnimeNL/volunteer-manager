// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { createContext, useContext } from 'react';

import LinearProgress from '@mui/material/LinearProgress';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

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

/**
 * Clamps a progress percentage to `[0, 100]`.
 */
export function clampProgress(value: number): number {
    return Math.min(100, Math.max(0, value));
}

/**
 * Hairline progress track displayed beneath active or bounded schedule rows.
 */
export const ScheduleRowProgress = styled(LinearProgress)(({ theme }) => ({
    backgroundColor: mixColor((theme.vars || theme).palette.text.primary, 10),
    height: 2,
    marginTop: theme.spacing(0.75),
}));
