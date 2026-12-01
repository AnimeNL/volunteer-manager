// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import type { Theme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { styled } from '@mui/material/styles';

import type { ScheduleListRowState } from './ScheduleListContext';
import type { ScheduleRowProgressColor } from './ScheduleRowPrimitives';
import { ScheduleRowContent, scheduleRowHoverVariants,
    scheduleRowSurfaceVariants } from './ScheduleRowPrimitives';
import { mixColor } from '../lib/scheduleStyles';
import { useActivityRippleKey } from './InteractiveSurface';
import { useScheduleListVariant } from './ScheduleListContext';

/**
 * Props accepted by the `<ScheduleListRow>` component.
 */
interface ScheduleListRowProps {
    /**
     * Optional inline badge rendered immediately after the title without being clipped on narrow
     * viewports (e.g. a multi-ticket count pill).
     */
    badge?: React.ReactNode;

    /**
     * Whether to display a trailing navigation chevron beside the right-aligned metadata.
     */
    chevron?: boolean;

    /**
     * Whether the item has been favourited by the volunteer, displaying a star icon beside the
     * trailing metadata.
     */
    favourite?: boolean;

    /**
     * Whether the item is hidden from visitors, displaying a slashed-eye indicator.
     */
    hidden?: boolean;

    /**
     * Optional destination URL making the row an interactive Next.js link.
     */
    href?: string;

    /**
     * Optional leading adornment rendered before the title (e.g. a volunteer avatar or team dot).
     */
    leading?: React.ReactNode;

    /**
     * Optional completion percentage (`0` to `100`) rendered as a subtle 2px progress track
     * beneath non-past rows.
     */
    progress?: number;

    /**
     * Colour role for `<LinearProgress>` when `progress` is set. Defaults to `'primary'`.
     */
    progressColor?: ScheduleRowProgressColor;

    /**
     * Visual state of the row: `'default'`, `'active'` (live), or `'past'` (finished).
     */
    state?: ScheduleListRowState;

    /**
     * Optional muted second line rendered beneath the title (e.g. locations summary on Areas).
     */
    subtitle?: React.ReactNode;

    /**
     * Whether the item represents a ticketed event, displaying a ticket icon beside the trailing
     * metadata.
     */
    ticketed?: boolean;

    /**
     * Primary single-line label for the row.
     */
    title: React.ReactNode;

    /**
     * Optional compact right-aligned metadata (e.g. tabular time range or location count).
     */
    trailing?: React.ReactNode;
}

/**
 * Link wrapper isolating `useActivityRippleKey()` so non-interactive rows avoid hook overhead.
 */
function RowLink(props: RowSurfaceProps & {
    children: React.ReactNode;
    'data-active'?: true;
    href: string;
}) {
    const { children, href, ...surfaceProps } = props;
    const rippleKey = useActivityRippleKey();

    return (
        <RowButton {...surfaceProps} key={rippleKey} component={Link} href={href}>
            {children}
        </RowButton>
    );
}

/**
 * Dense, reusable schedule row supporting active live highlights with hairline progress tracks,
 * finished strikethrough states, hidden-item indicators, and optional link navigation.
 */
export function ScheduleListRow(props: ScheduleListRowProps) {
    const {
        badge,
        chevron = false,
        favourite = false,
        hidden = false,
        href,
        leading,
        progress,
        progressColor = 'primary',
        state = 'default',
        subtitle,
        ticketed = false,
        title,
        trailing,
    } = props;

    const segmented = useScheduleListVariant() === 'segmented';

    const inner = (
        <ScheduleRowContent
            badge={badge}
            endAdornment={chevron
                ? <ChevronRightIcon fontSize="small" sx={{ color: 'text.disabled' }} />
                : undefined}
            favourite={favourite}
            hidden={hidden}
            highlighted={state === 'active'}
            leading={leading}
            progress={progress}
            progressColor={progressColor}
            state={state}
            subtitle={subtitle}
            ticketed={ticketed}
            title={title}
            trailing={trailing} />
    );

    const surfaceProps = {
        'data-active': state === 'active' || undefined,
        hasSubtitle: !!subtitle,
        isHidden: hidden,
        rowState: state,
        segmented,
    };

    if (href) {
        return (
            <RowLink {...surfaceProps} href={href}>
                {inner}
            </RowLink>
        );
    }

    return (
        <RowStatic {...surfaceProps}>
            {inner}
        </RowStatic>
    );
}

/**
 * Styling props forwarded to `<RowButton>` and `<RowStatic>`.
 */
interface RowSurfaceProps {
    hasSubtitle: boolean;
    isHidden: boolean;
    rowState: ScheduleListRowState;
    segmented?: boolean;
}

/**
 * Filter preventing internal row styling props from reaching the underlying DOM element.
 */
const isRowSurfaceProp = (prop: PropertyKey) =>
    prop !== 'hasSubtitle' && prop !== 'isHidden' && prop !== 'rowState' && prop !== 'segmented';

/**
 * Builds a subtle 45-degree repeating hatch background image using the given CSS colour expression.
 */
function debossedHatch(color: string): string {
    return (
        `repeating-linear-gradient(-45deg, ${color}, ${color} 4px, ` +
        'transparent 4px, transparent 12px)'
    );
}

/**
 * Shared row surface styling for both interactive (`<RowButton>`) and static (`<RowStatic>`) rows.
 */
function rowSurfaceStyles(theme: Theme) {
    const palette = (theme.vars || theme).palette;

    const lightStripe = mixColor(palette.text.primary, 3.2);
    const darkStripe = mixColor(palette.common.black, 7.5);
    const lightPastStripe = mixColor(palette.text.primary, 2);
    const darkPastStripe = mixColor(palette.common.black, 4.5);

    return {
        display: 'flex',
        padding: theme.spacing(1.125, 1.5),
        textAlign: 'left' as const,
        textDecoration: 'none',
        width: '100%',
        variants: [
            {
                props: { hasSubtitle: true },
                style: {
                    padding: theme.spacing(1.25, 1.5),
                },
            },
            ...scheduleRowSurfaceVariants(theme),
            {
                props: { isHidden: true },
                style: {
                    backgroundImage: debossedHatch(lightStripe),
                    ...theme.applyStyles('dark', {
                        backgroundImage: debossedHatch(darkStripe),
                    }),
                },
            },
            {
                props: { isHidden: true, rowState: 'past' as ScheduleListRowState },
                style: {
                    backgroundImage: debossedHatch(lightPastStripe),
                    ...theme.applyStyles('dark', {
                        backgroundImage: debossedHatch(darkPastStripe),
                    }),
                },
            },
        ],
    };
}

/**
 * Interactive row button rendered when `href` is provided.
 */
const RowButton = styled(ButtonBase, {
    shouldForwardProp: isRowSurfaceProp,
})<RowSurfaceProps>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const baseSurface = rowSurfaceStyles(theme);

    return {
        ...baseSurface,
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),

        '&:hover': {
            backgroundColor: palette.action.hover,
        },

        variants: [
            ...baseSurface.variants,
            ...scheduleRowHoverVariants(theme),
        ],
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<RowSurfaceProps>>;

/**
 * Non-interactive row container matching `<RowButton>` geometry and state surface.
 */
const RowStatic = styled(Box, {
    shouldForwardProp: isRowSurfaceProp,
})<RowSurfaceProps>(({ theme }) => rowSurfaceStyles(theme));
