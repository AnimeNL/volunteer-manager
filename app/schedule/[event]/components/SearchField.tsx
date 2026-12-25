// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRef } from 'react';

import Box from '@mui/material/Box';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import InputBase, { inputBaseClasses } from '@mui/material/InputBase';
import SearchIcon from '@mui/icons-material/Search';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

import { kHeaderBarHeightPx, kPillBorderRadius } from '../Constants';

/**
 * Props accepted by `<SearchField>`.
 */
interface SearchFieldProps {
    /**
     * Accessible label applied to the underlying search input.
     */
    ariaLabel: string;

    /**
     * Browser autocomplete attribute. Defaults to `'off'`.
     */
    autoComplete?: string;

    /**
     * Accessible label for the clear button. Defaults to `'Clear filter'`.
     */
    clearLabel?: string;

    /**
     * Optional trailing element (such as a live match count `<Badge>`).
     */
    endAdornment?: React.ReactNode;

    /**
     * Optional ref forwarded to the underlying `<input>` element.
     */
    inputRef?: React.RefObject<HTMLInputElement | null>;

    /**
     * Callback invoked whenever the input text changes.
     */
    onChange: (value: string) => void;

    /**
     * Optional callback invoked after clearing the field via button or `Escape`.
     */
    onClear?: () => void;

    /**
     * Placeholder text displayed while the field is empty.
     */
    placeholder?: string;

    /**
     * Current controlled input value.
     */
    value: string;
}

/**
 * Material Design 3 pill search input with leading search icon, focus-preserving clear button,
 * Escape-to-clear handling, and optional trailing adornment slot.
 */
export function SearchField(props: SearchFieldProps) {
    const {
        ariaLabel,
        autoComplete = 'off',
        clearLabel = 'Clear filter',
        endAdornment,
        inputRef,
        onChange,
        onClear,
        placeholder,
        value,
    } = props;

    const internalRef = useRef<HTMLInputElement>(null);
    const resolvedRef = inputRef ?? internalRef;

    function handleClear() {
        onChange('');
        onClear?.();
        resolvedRef.current?.focus();
    }

    function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'Escape' && value.length > 0) {
            event.preventDefault();
            handleClear();
        }
    }

    function handleBarMouseDown(event: React.MouseEvent) {
        const input = resolvedRef.current;
        if (input && document.activeElement === input && event.target !== input)
            event.preventDefault();
    }

    return (
        <FieldRoot
            onClick={() => resolvedRef.current?.focus()}
            onMouseDown={handleBarMouseDown}>
            <SearchIcon fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
            <InputBase
                autoComplete={autoComplete}
                fullWidth
                inputProps={{ 'aria-label': ariaLabel }}
                inputRef={resolvedRef}
                onChange={event => onChange(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                sx={{ [`& .${inputBaseClasses.input}`]: { p: 0 } }}
                value={value} />
            {endAdornment}
            { value.length > 0 &&
                <IconButton
                    aria-label={clearLabel}
                    onClick={event => {
                        event.stopPropagation();
                        handleClear();
                    }}
                    onMouseDown={event => event.preventDefault()}
                    size="small"
                    sx={{ color: 'text.secondary' }}>
                    <CloseIcon fontSize="small" />
                </IconButton> }
        </FieldRoot>
    );
}

const FieldRoot = styled(Box)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.background.paper,
        border: `1px solid ${mixColor(palette.divider, 65)}`,
        borderRadius: kPillBorderRadius,
        color: palette.text.primary,
        cursor: 'text',
        display: 'flex',
        gap: theme.spacing(1),
        height: kHeaderBarHeightPx,
        minWidth: 0,
        paddingLeft: theme.spacing(1.75),
        paddingRight: theme.spacing(1),
        transition: theme.transitions.create([ 'border-color', 'background-color' ], {
            duration: theme.transitions.duration.short,
        }),

        '&:hover': {
            borderColor: palette.divider,
        },

        '&:focus-within': {
            borderColor: palette.primary.main,
        },
    };
});
