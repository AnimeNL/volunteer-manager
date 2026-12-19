// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { type FieldValues, type SelectElementProps, SelectElement } from '@proxy/react-hook-form-mui';

/**
 * Option accepted by the <BooleanSelectElement> component.
 */
export interface BooleanSelectOption {
    /**
     * Boolean value represented by this option, or `''` for an explicit unset/default option.
     */
    id: true | false | '';

    /**
     * Human-readable label shown in the dropdown.
     */
    label: string;

    /**
     * Whether this option is disabled.
     */
    disabled?: boolean;
}

/**
 * Encodes a form value (`boolean`, `''`, `null`, or `undefined`) into the string representation
 * expected by MUI's <Select> / <MenuItem>.
 */
function toSelectValue(value: unknown): string {
    if (value === true)
        return 'true';
    if (value === false)
        return 'false';

    return '';
}

/**
 * Decodes the string value emitted by MUI's <Select> back into a `boolean` (or `''` when unset).
 */
function fromSelectValue(value: unknown): boolean | '' {
    if (value === 'true')
        return true;
    if (value === 'false')
        return false;

    return '';
}

/**
 * Props accepted by the <BooleanSelectElement> component.
 */
type BooleanSelectElementProps =
    Omit<
        SelectElementProps,
        | 'labelKey' | 'objectOnChange' | 'onChange' | 'options' | 'rules' | 'transform' | 'type'
        | 'valueKey'
    > & {
        /**
         * Options to present in the select.
         */
        options: readonly BooleanSelectOption[];
    };

/**
 * Form-integrated select element for boolean fields. Keeps React Hook Form state as `boolean`
 * (or `''` when unset), translates to string values at the MUI <Select> boundary, and handles
 * `required` validation without React Hook Form's built-in `required` rule rejecting `false`.
 */
export function BooleanSelectElement(props: BooleanSelectElementProps) {
    const { options, required, slotProps, ...selectProps } = props;

    const encodedOptions = options.map(option => ({ ...option, id: toSelectValue(option.id) }));

    const rules = required
        ? { validate: (value: unknown) => typeof value === 'boolean' || 'This field is required' }
        : undefined;

    const mergedSlotProps = required
        ? {
            ...slotProps,
            inputLabel: {
                required: true,
                ...(typeof slotProps?.inputLabel === 'object' ? slotProps.inputLabel : undefined),
            },
        }
        : slotProps;

    return (
        <SelectElement<FieldValues, string, unknown>
            {...selectProps} options={encodedOptions} rules={rules} slotProps={mergedSlotProps}
            transform={{
                input: toSelectValue,
                output: event => fromSelectValue(event.target.value),
            }} />
    );
}
