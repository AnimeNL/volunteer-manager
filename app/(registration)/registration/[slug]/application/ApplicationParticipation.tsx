// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { z } from 'zod/v4';

import { SelectElement, TextareaAutosizeElement } from '@proxy/react-hook-form-mui';

import Grid from '@mui/material/Grid';

import type { kServiceHoursProperty, kServiceTimingProperty } from './ApplicationActions';

type ServiceHourValues = z.TypeOf<typeof kServiceHoursProperty>;
type ServiceTimingValues = z.TypeOf<typeof kServiceTimingProperty>;

/**
 * Valid options for the number of hours volunteers are willing to work. When updating an ID, make
 * sure that `kDefaultValues` is updated as well.
 */
const kServiceHoursOptions: { id: ServiceHourValues, label: string }[] = [
    { id: '12', label: 'Up to 12 hours' },
    { id: '16', label: '12–16 hours' },
    { id: '20', label: '16–20 hours' },
    { id: '24', label: 'More than 20 hours' },
];

/**
 * Valid options for the timing of shifts a volunteer could be issued. When updating an ID, make
 * sure that `kDefaultValues` is updated as well.
 */
const kServiceTimingOption: { id: ServiceTimingValues, label: string }[] = [
    { id: '8-20', label: 'Early (08:00–20:00)' },
    { id: '10-0', label: 'Regular (10:00–00:00)' },
    { id: '14-3', label: 'Late (14:00–03:00)' },
];

/**
 * The <ApplicationAvailabilityForm> component contains the necessary Grid rows to display a
 * volunteer's preferences in regards to the number of shifts they'll serve, the timing of those
 * shifts and further availability preferences they may have.
 */
export function ApplicationAvailabilityForm() {
    return (
        <>
            <Grid size={{ xs: 12, sm: 6 }}>
                <SelectElement name="serviceHours" label="Number of shifts" required
                               options={kServiceHoursOptions} fullWidth size="small" />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
                <SelectElement name="serviceTiming" label="Timing of shifts" required
                               options={kServiceTimingOption} fullWidth size="small" />
            </Grid>
            <Grid size={{ xs: 12 }}>
                <TextareaAutosizeElement name="preferences" fullWidth size="small"
                                         label="Anything we should know about?" />
            </Grid>
        </>
    );
}
