// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import ButtonBase from '@mui/material/ButtonBase';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/**
 * Single selectable option inside `<SegmentedControl>`.
 */
interface SegmentedControlOption<T extends string> {
    /**
     * Optional icon element rendered inside the option segment.
     */
    icon?: React.ReactNode;

    /**
     * Accessible label for the option, also displayed as text when `icon` is omitted.
     */
    label: string;

    /**
     * Value passed to `onChange` when this segment is selected.
     */
    value: T;
}

/**
 * Props accepted by `<SegmentedControl>`.
 */
interface SegmentedControlProps<T extends string> {
    /**
     * Accessible group label describing the controlled choice.
     */
    'aria-label': string;

    /**
     * Callback invoked when the user selects a different option.
     */
    onChange: (value: T) => void;

    /**
     * Ordered list of mutually exclusive options rendered as equal-width segments.
     */
    options: readonly SegmentedControlOption<T>[];

    /**
     * Currently selected option value.
     */
    value: T;
}

/**
 * Material Design 3 Expressive segmented control featuring a sliding tonal pill thumb that
 * respects `prefers-reduced-motion: reduce`.
 */
export function SegmentedControl<T extends string>(props: SegmentedControlProps<T>) {
    const { 'aria-label': ariaLabel, onChange, options, value } = props;
    const rawIndex = options.findIndex(option => option.value === value);
    const activeIndex = rawIndex >= 0 ? rawIndex : 0;

    return (
        <Track aria-label={ariaLabel} count={options.length} role="radiogroup">
            <Thumb
                aria-hidden="true"
                style={{
                    transform: `translateX(${activeIndex * 100}%)`,
                    width: `calc((100% - 6px) / ${options.length})`,
                }} />
            { options.map(option => {
                const selected = option.value === value;
                return (
                    <SegmentButton
                        key={option.value}
                        aria-checked={selected}
                        aria-label={option.label}
                        onClick={() => onChange(option.value)}
                        role="radio"
                        selected={selected}
                        title={option.icon ? option.label : undefined}>
                        {option.icon ?? option.label}
                    </SegmentButton>
                );
            }) }
        </Track>
    );
}

const Track = styled('div', {
    shouldForwardProp: prop => prop !== 'count',
})<{ count: number }>(({ count, theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.background.paper,
        borderRadius: kPillBorderRadius,
        boxShadow: `inset 0 0 0 1px ${mixColor(palette.divider, 60)}`,
        display: 'grid',
        gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
        padding: 3,
        position: 'relative',
    };
});

const Thumb = styled('div')(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.secondary.main,
    borderRadius: kPillBorderRadius,
    bottom: 3,
    left: 3,
    pointerEvents: 'none',
    position: 'absolute',
    top: 3,
    transition: 'transform 240ms cubic-bezier(0.2, 0, 0, 1)',
    '@media (prefers-reduced-motion: reduce)': {
        transition: 'none',
    },
}));

const SegmentButton = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'selected',
})<{ selected: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        color: palette.text.secondary,
        display: 'inline-flex',
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 500,
        height: 32,
        justifyContent: 'center',
        position: 'relative',
        transition: theme.transitions.create('color', {
            duration: theme.transitions.duration.shorter,
        }),
        zIndex: 1,
        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
        },

        variants: [
            {
                props: { selected: true },
                style: {
                    color: palette.secondary.contrastText,
                    fontWeight: 600,
                },
            },
        ],
    };
});
