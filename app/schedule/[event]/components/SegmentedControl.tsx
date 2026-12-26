// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import ButtonBase from '@mui/material/ButtonBase';
import { styled } from '@mui/material/styles';

import { ResponsiveLabel } from './ResponsiveLabel';
import { kReducedMotionNone, omitProps } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

interface SegmentedControlOption<T extends string> {
    icon?: React.ReactNode;
    label: string;
    shortLabel?: string;
    value: T;
}

interface SegmentedControlProps<T extends string> {
    'aria-label': string;
    onChange: (value: T) => void;
    options: readonly SegmentedControlOption<T>[];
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
                        {option.icon ??
                            <ResponsiveLabel full={option.label} short={option.shortLabel} />}
                    </SegmentButton>
                );
            }) }
        </Track>
    );
}

const Track = styled('div', {
    shouldForwardProp: omitProps('count'),
})<{ count: number }>(({ count, theme }) => ({
    backgroundColor: (theme.vars || theme).palette.background.paper,
    borderRadius: kPillBorderRadius,
    display: 'grid',
    gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
    padding: 3,
    position: 'relative',
}));

const Thumb = styled('div')(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.secondary.main,
    borderRadius: kPillBorderRadius,
    bottom: 3,
    left: 3,
    pointerEvents: 'none',
    position: 'absolute',
    top: 3,
    transition: 'transform 240ms cubic-bezier(0.2, 0, 0, 1)',
    ...kReducedMotionNone,
}));

const SegmentButton = styled(ButtonBase, {
    shouldForwardProp: omitProps('selected'),
})<{ selected: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        ...theme.typography.caption,
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        color: palette.text.secondary,
        display: 'inline-flex',
        fontWeight: 500,
        height: 32,
        justifyContent: 'center',
        paddingInline: theme.spacing(2.5),
        position: 'relative',
        transition: theme.transitions.create('color', {
            duration: theme.transitions.duration.shorter,
        }),
        zIndex: 1,
        ...kReducedMotionNone,
        variants: [{ props: { selected: true }, style: { color: palette.secondary.contrastText } }],
    };
});
