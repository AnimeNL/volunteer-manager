// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ShirtFit, ShirtSize } from '@lib/database';

/**
 * Options for a <SelectElement> for binary answers.
 */
export const kBooleanOptions = [
    { id: 1, label: 'Yes' },
    { id: 0, label: 'No' },
];

/**
 * Options for a <SelectElement> for t-shirt fit options.
 */
export const kTShirtFitOptions: { id: ShirtFit, label: string }[] = [
    { id: 'Regular', label: 'Regular' },
    { id: 'Girly', label: 'Girly' },
];

/**
 * Options for a <SelectElement> for t-shirt size options.
 */
export const kTShirtSizeOptions: { id: ShirtSize, label: string }[] = [
    { id: 'XS', label: 'XS' },
    { id: 'S', label: 'Small' },
    { id: 'M', label: 'Medium' },
    { id: 'L', label: 'Large' },
    { id: 'XL', label: 'XL' },
    { id: 'XXL', label: 'XXL' },
    { id: '3XL', label: '3XL' },
    { id: '4XL', label: '4XL' },
];
