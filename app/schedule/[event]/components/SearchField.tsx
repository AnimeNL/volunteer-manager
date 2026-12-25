// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRef } from 'react';

import type { InputBaseProps } from '@mui/material/InputBase';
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
    ariaLabel: string;
    clearLabel?: string;
    disabled?: boolean;
    endAdornment?: React.ReactNode;
    inputProps?: InputBaseProps['inputProps'];
    inputRef?: React.RefObject<HTMLInputElement | null>;
    onBlur?: React.FocusEventHandler<HTMLInputElement>;
    onChange: (value: string) => void;
    onFocus?: React.FocusEventHandler<HTMLInputElement>;
    onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
    onMouseEnter?: React.MouseEventHandler<HTMLDivElement>;
    onPointerDown?: React.PointerEventHandler<HTMLDivElement>;
    placeholder?: string;
    role?: string;
    rootRef?: React.Ref<HTMLDivElement>;
    value: string;
    variant?: 'card' | 'dock';
}

/**
 * Material Design 3 pill search input with leading search icon, focus-preserving clear button,
 * Escape-to-clear handling, and optional trailing adornment slot.
 */
export function SearchField(props: SearchFieldProps) {
    const {
        ariaLabel,
        clearLabel = 'Clear filter',
        disabled = false,
        endAdornment,
        inputProps,
        inputRef,
        onBlur,
        onChange,
        onFocus,
        onKeyDown,
        onMouseEnter,
        onPointerDown,
        placeholder,
        role,
        rootRef,
        value,
        variant = 'card',
    } = props;

    const internalRef = useRef<HTMLInputElement>(null);
    const resolvedRef = inputRef ?? internalRef;

    function handleClear() {
        onChange('');
        resolvedRef.current?.focus();
    }

    function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        onKeyDown?.(event);
        if (event.defaultPrevented)
            return;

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
            aria-disabled={disabled || undefined}
            disabled={disabled}
            onClick={disabled ? undefined : () => resolvedRef.current?.focus()}
            onMouseDown={disabled ? undefined : handleBarMouseDown}
            onMouseEnter={disabled ? undefined : onMouseEnter}
            onPointerDown={disabled ? undefined : onPointerDown}
            ref={rootRef}
            role={role}
            variant={variant}>
            <SearchIcon
                fontSize="small"
                sx={{ color: disabled ? 'text.disabled' : 'text.secondary', flexShrink: 0 }} />
            <InputBase
                autoComplete="off"
                disabled={disabled}
                fullWidth
                inputProps={{ 'aria-label': ariaLabel, ...inputProps }}
                inputRef={resolvedRef}
                onBlur={onBlur}
                onChange={event => onChange(event.target.value)}
                onFocus={onFocus}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                size="small"
                sx={{ [`& .${inputBaseClasses.input}`]: { p: 0 } }}
                value={value} />
            {endAdornment}
            { !disabled && value.length > 0 &&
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

const FieldRoot = styled(Box, {
    shouldForwardProp: prop => prop !== 'disabled' && prop !== 'variant',
})<{ disabled: boolean; variant: 'card' | 'dock' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        color: palette.text.primary,
        cursor: 'text',
        display: 'flex',
        gap: theme.spacing(1),
        height: kHeaderBarHeightPx,
        minWidth: 0,
        paddingLeft: theme.spacing(1.75),
        paddingRight: theme.spacing(1),

        variants: [
            {
                props: { variant: 'card' },
                style: {
                    backgroundColor: palette.background.paper,
                    border: `1px solid ${mixColor(palette.divider, 65)}`,
                    transition: theme.transitions.create([ 'border-color', 'background-color' ], {
                        duration: theme.transitions.duration.short,
                    }),
                    '&:hover': { borderColor: palette.divider },
                    '&:focus-within': { borderColor: palette.primary.main },
                },
            },
            {
                props: { variant: 'dock' },
                style: {
                    backgroundColor: palette.m3.dock,
                    boxShadow: `0 1px 2px ${mixColor(palette.common.black, 5)}`,
                    flex: '1 1 auto',
                    overflow: 'hidden',
                    transition: theme.transitions.create([ 'background-color', 'box-shadow' ], {
                        duration: theme.transitions.duration.short,
                    }),
                    ...theme.applyStyles('dark', {
                        boxShadow: `0 0 0 1px ${mixColor(palette.divider, 65)}`,
                    }),
                },
            },
            {
                props: { disabled: false, variant: 'dock' },
                style: {
                    '&:hover': {
                        backgroundColor: mixColor(palette.m3.dock, 95, palette.text.primary),
                        boxShadow: `0 2px 6px ${mixColor(palette.common.black, 8)}`,
                        ...theme.applyStyles('dark', {
                            backgroundColor: mixColor(palette.m3.dock, 92, palette.text.primary),
                            boxShadow: `0 0 0 1px ${palette.divider}`,
                        }),
                    },
                    '&:focus-within': {
                        backgroundColor: palette.m3.dockActive,
                    },
                },
            },
            {
                props: { disabled: true },
                style: {
                    color: palette.text.disabled,
                    cursor: 'default',
                },
            },
        ],
    };
});
