// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/**
 * Semantic Material Design 3 severity tones supported by `<Badge>`.
 */
type BadgeSeverity = 'error' | 'info' | 'primary' | 'secondary' | 'success' | 'warning';

/**
 * Ambient motion mode for `<Badge>`. All animations are disabled under
 * `prefers-reduced-motion: reduce`.
 */
type BadgeAnimation = 'breathe' | 'none' | 'pulse';

/**
 * Surrounding surface token used for tonal blending and anchored cutout rings.
 */
type BadgeSurface =
    'activeRow' | 'card' | 'errorCard' | 'floatingNav' | 'header' | 'secondary' | 'sheet' | 'shell';

/**
 * Display form of `<Badge>`.
 */
type BadgeVariant = 'count' | 'dot';

/**
 * Props accepted by the canonical `<Badge>` component.
 */
interface BadgeProps {
    /**
     * Accessible label describing the badge meaning (e.g. `"3 pending help requests"`).
     */
    'aria-label'?: string;

    /**
     * Optional ambient animation mode. Defaults to `'none'`.
     */
    animation?: BadgeAnimation;

    /**
     * Optional element (such as an icon) to anchor the badge to its top-right corner.
     */
    children?: React.ReactNode;

    /**
     * Numeric count rendered when `variant` is `'count'`. Values `<= 0` hide the badge unless
     * `showZero` is enabled.
     */
    count?: number;

    /**
     * Explicit CSS colour overriding `surface` for tonal blending and anchored cutout rings (e.g.
     * on analogous overview Bento tiles).
     */
    cutoutColor?: string;

    /**
     * Whether to render an integrated live indicator dot inside a standalone numeric badge.
     * Ignored when `variant` is `'dot'` or when anchored over `children`.
     */
    liveDot?: boolean;

    /**
     * Maximum count displayed before truncating with `+`. Defaults to `99`.
     */
    max?: number;

    /**
     * Material Design 3 tonal severity preset. Defaults to `'secondary'`.
     */
    severity?: BadgeSeverity;

    /**
     * Whether zero counts remain visible. Defaults to `false`.
     */
    showZero?: boolean;

    /**
     * Surface token sitting behind the badge for tonal blending and cutout rings. Defaults to
     * `'sheet'`.
     */
    surface?: BadgeSurface;

    /**
     * Optional tooltip text displayed when hovering or focusing the badge.
     */
    title?: string;

    /**
     * Visual form of the badge. Defaults to `'count'` when `count` is provided, else `'dot'`.
     */
    variant?: BadgeVariant;

    /**
     * Explicit visibility override. Defaults to `true` for dots and `showZero || (count ?? 0) > 0`
     * for numeric counts.
     */
    visible?: boolean;
}

/**
 * Canonical Material Design 3 Expressive badge supporting tonal severities, dots, tabular numeric
 * counts, icon-anchored cutouts, and reduced-motion-safe ambient and transition animations.
 */
export function Badge(props: BadgeProps) {
    const {
        'aria-label': ariaLabel,
        animation = 'none',
        children,
        count,
        cutoutColor,
        liveDot = false,
        max = 99,
        severity = 'secondary',
        showZero = false,
        surface = 'sheet',
        title,
        variant,
        visible,
    } = props;

    const resolvedVariant: BadgeVariant = variant ?? (count !== undefined ? 'count' : 'dot');
    const isAnchored = children !== undefined;
    const isVisible = visible !== undefined
        ? visible
        : (resolvedVariant === 'dot' || showZero || (count ?? 0) > 0);
    const showLiveDot = liveDot && !isAnchored && resolvedVariant === 'count';

    const [ prevState, setPrevState ] = useState<{
        changeKey: number;
        changeKind: 'bump' | 'enter' | 'none';
        count?: number;
        visible: boolean;
    }>({ changeKey: 0, changeKind: 'none', count, visible: isVisible });

    if (prevState.visible !== isVisible || prevState.count !== count) {
        let nextKind: 'bump' | 'enter' | 'none' = 'none';
        if (isVisible && !prevState.visible)
            nextKind = 'enter';
        else if (isVisible && resolvedVariant === 'count' && prevState.count !== count)
            nextKind = 'bump';

        setPrevState({
            changeKey: nextKind === 'none' ? prevState.changeKey : prevState.changeKey + 1,
            changeKind: nextKind,
            count,
            visible: isVisible,
        });
    }

    const formattedCount = count !== undefined && count > max ? `${max}+` : `${count ?? 0}`;
    const isAccessibleDot = resolvedVariant === 'dot' && !!ariaLabel;
    const badgeAriaHidden = isAccessibleDot ? undefined : (!ariaLabel ? true : undefined);

    const badgeElement = isVisible ? (
        <StyledBadge
            anchored={isAnchored}
            animation={animation}
            aria-hidden={badgeAriaHidden}
            aria-label={ariaLabel}
            badgeVariant={resolvedVariant}
            changeKind={prevState.changeKind}
            hasLiveDot={showLiveDot}
            key={prevState.changeKind === 'bump' ? `bump-${prevState.changeKey}` : 'badge'}
            role={isAccessibleDot ? 'img' : undefined}
            severity={severity}
            style={cutoutColor
                ? { '--schedule-badge-surface': cutoutColor } as React.CSSProperties
                : undefined}
            surface={surface}>
            { showLiveDot && <BadgeInlineDot aria-hidden="true" pulsing={animation === 'pulse'} /> }
            { resolvedVariant === 'count' && (
                prevState.changeKind === 'bump'
                    ? <BadgeDigit key={prevState.changeKey}>{formattedCount}</BadgeDigit>
                    : formattedCount
            ) }
        </StyledBadge>
    ) : null;

    if (!isAnchored && !badgeElement)
        return null;

    const content = isAnchored ? (
        <BadgeAnchor>
            {children}
            {badgeElement}
        </BadgeAnchor>
    ) : badgeElement;

    if (title && content) {
        return (
            <Tooltip title={title}>
                {content}
            </Tooltip>
        );
    }

    return content;
}

const BadgeAnchor = styled('span')({
    alignItems: 'center',
    display: 'inline-flex',
    flexShrink: 0,
    justifyContent: 'center',
    position: 'relative',
});

const BadgeInlineDot = styled('span', {
    shouldForwardProp: prop => prop !== 'pulsing',
})<{ pulsing: boolean }>({
    backgroundColor: 'currentColor',
    borderRadius: '50%',
    flexShrink: 0,
    height: 6,
    position: 'relative',
    width: 6,

    variants: [
        {
            props: { pulsing: true },
            style: {
                '&::before': {
                    animation: 'schedule-pulse-ring 2s cubic-bezier(0.2, 0, 0, 1) infinite',
                    backgroundColor: 'currentColor',
                    borderRadius: '50%',
                    content: '""',
                    inset: 0,
                    pointerEvents: 'none',
                    position: 'absolute',
                },
                '@media (prefers-reduced-motion: reduce)': {
                    '&::before': {
                        animation: 'none',
                        display: 'none',
                    },
                },
            },
        },
    ],
});

const BadgeDigit = styled('span')({
    animation: 'schedule-badge-digit-slide 200ms cubic-bezier(0.2, 0, 0, 1)',
    display: 'inline-block',
    '@media (prefers-reduced-motion: reduce)': {
        animation: 'none',
    },
});

const kNonBadgeProps = new Set<PropertyKey>([
    'anchored', 'animation', 'badgeVariant', 'changeKind', 'hasLiveDot', 'severity', 'surface',
]);

interface StyledBadgeProps {
    anchored: boolean;
    animation: BadgeAnimation;
    badgeVariant: BadgeVariant;
    changeKind: 'bump' | 'enter' | 'none';
    hasLiveDot: boolean;
    severity: BadgeSeverity;
    surface: BadgeSurface;
}

const StyledBadge = styled('span', {
    shouldForwardProp: prop => !kNonBadgeProps.has(prop),
})<StyledBadgeProps>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        display: 'inline-flex',
        flexShrink: 0,
        fontVariantNumeric: 'tabular-nums',
        fontWeight: 600,
        justifyContent: 'center',
        lineHeight: 1,
        position: 'relative',
        userSelect: 'none',
        whiteSpace: 'nowrap',

        variants: [
            {
                props: { surface: 'sheet' },
                style: { '--schedule-badge-surface': palette.m3.sheet },
            },
            {
                props: { surface: 'card' },
                style: { '--schedule-badge-surface': palette.background.paper },
            },
            {
                props: { surface: 'shell' },
                style: { '--schedule-badge-surface': palette.background.default },
            },
            {
                props: { surface: 'floatingNav' },
                style: { '--schedule-badge-surface': palette.m3.floatingNav },
            },
            {
                props: { surface: 'secondary' },
                style: { '--schedule-badge-surface': palette.secondary.main },
            },
            {
                props: { surface: 'activeRow' },
                style: {
                    '--schedule-badge-surface':
                        mixColor(palette.secondary.main, 65, palette.background.paper),
                },
            },
            {
                props: { surface: 'errorCard' },
                style: {
                    '--schedule-badge-surface': mixColor(palette.error.main, 16, palette.m3.sheet),
                    ...theme.applyStyles('dark', {
                        '--schedule-badge-surface':
                            mixColor(palette.error.main, 22, palette.m3.sheet),
                    }),
                },
            },
            {
                props: { surface: 'header' },
                style: {
                    '--schedule-badge-surface': palette.background.default,
                    [theme.breakpoints.up('md')]: {
                        '--schedule-badge-surface': palette.m3.sheet,
                    },
                },
            },
            {
                props: { severity: 'error' },
                style: { '--schedule-badge-tone': palette.error.main },
            },
            {
                props: { severity: 'warning' },
                style: { '--schedule-badge-tone': palette.warning.main },
            },
            {
                props: { severity: 'info' },
                style: { '--schedule-badge-tone': palette.info.main },
            },
            {
                props: { severity: 'success' },
                style: { '--schedule-badge-tone': palette.success.main },
            },
            {
                props: { severity: 'primary' },
                style: { '--schedule-badge-tone': palette.primary.main },
            },
            {
                props: { severity: 'secondary' },
                style: { '--schedule-badge-tone': palette.text.secondary },
            },
            {
                props: { badgeVariant: 'count' },
                style: {
                    fontSize: theme.typography.caption.fontSize,
                    gap: 4,
                    height: 20,
                    minWidth: 20,
                    padding: '0 6px',
                },
            },
            {
                props: { anchored: true, badgeVariant: 'count' },
                style: {
                    boxShadow: '0 0 0 2px var(--schedule-badge-surface)',
                    fontSize: '0.6875rem',
                    fontWeight: 700,
                    height: 17,
                    minWidth: 17,
                    padding: '0 4.5px',
                    position: 'absolute',
                    right: -8,
                    top: -6,
                    zIndex: 1,
                },
            },
            {
                props: { badgeVariant: 'count', severity: 'error' },
                style: {
                    backgroundColor: palette.error.main,
                    color: palette.error.contrastText,
                    fontWeight: 700,
                },
            },
            {
                props: { badgeVariant: 'count', severity: 'secondary' },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                },
            },
            ...([ 'info', 'primary', 'success', 'warning' ] as const).flatMap(sev => [
                {
                    props: { badgeVariant: 'count' as const, severity: sev },
                    style: {
                        backgroundColor:
                            mixColor(palette[sev].main, 18, 'var(--schedule-badge-surface)'),
                        color: palette[sev].main,
                        ...theme.applyStyles('dark', {
                            backgroundColor:
                                mixColor(palette[sev].main, 26, 'var(--schedule-badge-surface)'),
                        }),
                    },
                },
                {
                    props: { anchored: false, badgeVariant: 'count' as const, severity: sev },
                    style: {
                        boxShadow: `inset 0 0 0 1px ${mixColor(palette[sev].main, 24)}`,
                        ...theme.applyStyles('dark', {
                            boxShadow: `inset 0 0 0 1px ${mixColor(palette[sev].main, 30)}`,
                        }),
                    },
                },
            ]),
            {
                props: { badgeVariant: 'dot' },
                style: {
                    backgroundColor: 'var(--schedule-badge-tone)',
                    borderRadius: '50%',
                    height: 8,
                    width: 8,
                },
            },
            {
                props: { anchored: false, badgeVariant: 'dot' },
                style: {
                    boxShadow: `0 0 0 3px ${mixColor('var(--schedule-badge-tone)', 24)}`,
                },
            },
            {
                props: { anchored: true, badgeVariant: 'dot' },
                style: {
                    boxShadow: '0 0 0 2px var(--schedule-badge-surface)',
                    position: 'absolute',
                    right: -2,
                    top: -2,
                    zIndex: 1,
                },
            },
            {
                props: { animation: 'breathe', badgeVariant: 'dot' },
                style: {
                    animation: 'schedule-pulse-dot 2.2s ease-in-out infinite',
                },
            },
            {
                props: { anchored: false, animation: 'breathe', badgeVariant: 'dot' },
                style: {
                    '@media (prefers-reduced-motion: reduce)': {
                        boxShadow: `0 0 0 3.5px ${mixColor('var(--schedule-badge-tone)', 30)}`,
                    },
                },
            },
            {
                props: { animation: 'pulse', badgeVariant: 'dot' },
                style: {
                    '&::before': {
                        animation: 'schedule-pulse-ring 2s cubic-bezier(0.2, 0, 0, 1) infinite',
                        backgroundColor: 'var(--schedule-badge-tone)',
                        borderRadius: '50%',
                        content: '""',
                        inset: 0,
                        pointerEvents: 'none',
                        position: 'absolute',
                    },
                },
            },
            {
                props: { anchored: false, animation: 'pulse', badgeVariant: 'dot' },
                style: {
                    '@media (prefers-reduced-motion: reduce)': {
                        boxShadow: `0 0 0 3.5px ${mixColor('var(--schedule-badge-tone)', 30)}`,
                    },
                },
            },
            {
                props: { animation: 'pulse', badgeVariant: 'count', hasLiveDot: false },
                style: {
                    '&::after': {
                        animation:
                            'schedule-badge-pill-pulse 2.2s cubic-bezier(0.2, 0, 0, 1) infinite',
                        border: '1.5px solid var(--schedule-badge-tone)',
                        borderRadius: kPillBorderRadius,
                        content: '""',
                        inset: 0,
                        pointerEvents: 'none',
                        position: 'absolute',
                    },
                },
            },
            {
                props: { changeKind: 'enter' },
                style: {
                    animation: 'schedule-badge-enter 280ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
                },
            },
            {
                props: { changeKind: 'bump' },
                style: {
                    animation: 'schedule-badge-bump 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                },
            },
        ],

        '@media (prefers-reduced-motion: reduce)': {
            animation: 'none',
            transition: 'none',
            '&::after, &::before': {
                animation: 'none',
                display: 'none',
            },
        },
    };
});
