// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import type SvgIcon from '@mui/material/SvgIcon';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import BookOutlinedIcon from '@mui/icons-material/BookOutlined';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import FeedbackOutlinedIcon from '@mui/icons-material/FeedbackOutlined';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LinearProgress from '@mui/material/LinearProgress';
import LocalHospitalOutlinedIcon from '@mui/icons-material/LocalHospitalOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import NotListedLocationOutlinedIcon from '@mui/icons-material/NotListedLocationOutlined';
import Paper from '@mui/material/Paper';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import Popper from '@mui/material/Popper';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import SearchIcon from '@mui/icons-material/Search';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { SearchResultItem, SearchShortcutIcon } from './searchTypes';
import { Avatar } from '@components/Avatar';
import { HiddenStatusIcon, StatusIcon } from '../components/ScheduleRowPrimitives';
import { IconBadge } from '../components/IconBadge';
import { KnowledgeBaseIcon } from '@components/KnowledgeBaseIcon';
import { TeamDot } from '../components/TeamDot';
import { floatingPillShadow, mixColor } from '../lib/scheduleStyles';
import { normalizeString } from '@lib/StringScore';
import { pluralize } from '../lib/format';

/**
 * Returns the DOM element ID for the option at `index` inside `listboxId`.
 */
export function getSearchOptionId(listboxId: string, index: number): string {
    return `${listboxId}-option-${index}`;
}

const kShortcutIconMap: Record<SearchShortcutIcon, typeof SvgIcon> = {
    'duty-book': BookOutlinedIcon,
    'feedback': FeedbackOutlinedIcon,
    'first-aid': LocalHospitalOutlinedIcon,
    'help-requests': NotListedLocationOutlinedIcon,
    'hotel': HotelOutlinedIcon,
    'scanner': QrCodeScannerIcon,
    'schedule': AccessTimeIcon,
    'security': ShieldOutlinedIcon,
    'ticket': ConfirmationNumberOutlinedIcon,
};

function renderLeadingVisual(item: SearchResultItem): React.ReactNode {
    switch (item.type) {
        case 'volunteer':
            return (
                <Avatar
                    size="small"
                    src={item.avatar}
                    sx={{ fontSize: '0.75rem', height: 32, width: 32 }}>
                    {item.label}
                </Avatar>
            );

        case 'team':
            return (
                <IconBadge size="sm">
                    <TeamDot color={item.teamColour} size={10} />
                </IconBadge>
            );

        case 'shift':
            return (
                <ShiftLeadingContainer>
                    <IconBadge size="sm">
                        <AccessTimeIcon fontSize="small" />
                    </IconBadge>
                    <ShiftTeamBadge>
                        <TeamDot color={item.teamColour} size={8} />
                    </ShiftTeamBadge>
                </ShiftLeadingContainer>
            );

        case 'activity':
            return (
                <IconBadge size="sm">
                    <EventNoteOutlinedIcon fontSize="small" />
                </IconBadge>
            );

        case 'location':
            return (
                <IconBadge size="sm">
                    <PlaceOutlinedIcon fontSize="small" />
                </IconBadge>
            );

        case 'area':
            return (
                <IconBadge size="sm">
                    <MapOutlinedIcon fontSize="small" />
                </IconBadge>
            );

        case 'knowledge':
            return (
                <IconBadge size="sm">
                    { !!item.icon && <KnowledgeBaseIcon fontSize="small" variant={item.icon} /> }
                    { !item.icon && <InfoOutlinedIcon fontSize="small" /> }
                </IconBadge>
            );

        case 'shortcut': {
            const Icon = item.icon && item.icon in kShortcutIconMap
                ? kShortcutIconMap[item.icon as SearchShortcutIcon]
                : InfoOutlinedIcon;
            return (
                <IconBadge size="sm" tone="muted">
                    <Icon fontSize="small" />
                </IconBadge>
            );
        }
    }
}

function renderHighlightedText(text: string, rawQuery: string): React.ReactNode {
    const query = rawQuery.trim();
    if (!query.length)
        return text;

    const normalizedText = normalizeString(text);
    const normalizedQuery = normalizeString(query);

    let matchStart = normalizedText.indexOf(normalizedQuery);
    let matchLength = matchStart !== -1 ? query.length : 0;

    if (matchStart === -1) {
        const tokens = normalizedQuery.split(/\s+/).filter(token => token.length >= 2);
        for (const token of tokens) {
            const index = normalizedText.indexOf(token);
            if (index !== -1 && token.length > matchLength) {
                matchStart = index;
                matchLength = token.length;
            }
        }
    }

    if (matchStart === -1 || matchLength === 0 || matchStart + matchLength > text.length)
        return text;

    return (
        <>
            {text.slice(0, matchStart)}
            <MatchHighlight>{text.slice(matchStart, matchStart + matchLength)}</MatchHighlight>
            {text.slice(matchStart + matchLength)}
        </>
    );
}

/**
 * Props accepted by the `<SearchOverlay>` component.
 */
interface SearchOverlayProps {
    activeIndex: number;
    anchorEl: HTMLElement | null;
    listboxId: string;
    loading: boolean;
    onActiveIndexChange: (index: number) => void;
    onSelect: (href: string) => void;
    open: boolean;
    query: string;
    results: readonly SearchResultItem[];
}

/**
 * Material Design 3 detached search results popover anchored beneath the header `<SearchDock>`.
 */
export function SearchOverlay(props: SearchOverlayProps) {
    const {
        activeIndex,
        anchorEl,
        listboxId,
        loading,
        onActiveIndexChange,
        onSelect,
        open,
        query,
        results,
    } = props;

    const router = useRouter();
    const [ anchorWidth, setAnchorWidth ] = useState<number | undefined>();

    useEffect(() => {
        if (!anchorEl) {
            setAnchorWidth(undefined);
            return;
        }

        const updateWidth = () => setAnchorWidth(anchorEl.getBoundingClientRect().width);
        updateWidth();

        const observer = typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(updateWidth)
            : undefined;
        observer?.observe(anchorEl);
        window.addEventListener('resize', updateWidth);

        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', updateWidth);
        };
    }, [ anchorEl ]);

    const prefetchTarget = open && results.length > 0
        ? (results[activeIndex]?.href ?? results[0]?.href)
        : undefined;

    useEffect(() => {
        if (!prefetchTarget)
            return;

        const timerId = setTimeout(() => {
            router.prefetch(prefetchTarget);
        }, 120);

        return () => clearTimeout(timerId);
    }, [ prefetchTarget, router ]);

    const showOverlay = open && Boolean(anchorEl);
    const trimmedQuery = query.trim();

    return (
        <Popper
            anchorEl={anchorEl}
            modifiers={[
                { name: 'offset', options: { offset: [ 0, 8 ] } },
                { name: 'preventOverflow', options: { padding: 12 } },
            ]}
            open={showOverlay}
            placement="bottom-start"
            sx={{
                width: { xs: 'calc(100vw - 24px)', md: anchorWidth ?? 'auto' },
                zIndex: 'modal',
            }}>
            <OverlaySurface elevation={0}>
                { loading && <LinearProgress sx={{ height: 2 }} /> }

                { loading && !results.length &&
                    <Box sx={{ px: 2, py: 2.5 }}>
                        <Typography color="textSecondary" variant="body2">
                            Loading search index…
                        </Typography>
                    </Box> }

                { !loading && !results.length &&
                    <Stack spacing={0.75} sx={{ alignItems: 'center', px: 2.5, py: 3 }}>
                        <EmptySearchBadge>
                            <SearchIcon fontSize="small" />
                        </EmptySearchBadge>
                        <Typography sx={{ fontWeight: 500, textAlign: 'center' }} variant="body2">
                            No matches for &ldquo;{trimmedQuery}&rdquo;
                        </Typography>
                        <Typography
                            color="textSecondary"
                            sx={{ textAlign: 'center' }}
                            variant="caption">
                            Try a volunteer’s name, event, location, or FAQ keyword.
                        </Typography>
                    </Stack> }

                { results.length > 0 &&
                    <>
                        <ResultsList id={listboxId} role="listbox">
                            { results.map((item, index) => {
                                const isActive = index === activeIndex;
                                const isAnswerMatch = item.matchSource === 'answer';

                                return (
                                    <ResultRow
                                        key={item.id}
                                        active={isActive}
                                        aria-selected={isActive}
                                        component={Link}
                                        href={item.href}
                                        id={getSearchOptionId(listboxId, index)}
                                        onClick={() => onSelect(item.href)}
                                        onMouseDown={event => event.preventDefault()}
                                        onMouseEnter={() => onActiveIndexChange(index)}
                                        role="option"
                                        striped={!!item.hidden}>
                                        <Box sx={{ flexShrink: 0 }}>
                                            {renderLeadingVisual(item)}
                                        </Box>
                                        <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                                            <Stack
                                                direction="row"
                                                spacing={0.75}
                                                sx={{ alignItems: 'center', minWidth: 0 }}>
                                                <Typography
                                                    noWrap
                                                    sx={{ lineHeight: 1.3 }}
                                                    variant="subtitle2">
                                                    {renderHighlightedText(item.label, query)}
                                                </Typography>
                                                { !!item.hidden && <HiddenStatusIcon /> }
                                                { !!item.limited &&
                                                    <StatusIcon
                                                        icon={
                                                            <LockOutlinedIcon fontSize="inherit" />
                                                        }
                                                        title="Access is limited"
                                                        tone="warning" /> }
                                            </Stack>
                                            <Typography
                                                color="textSecondary"
                                                noWrap
                                                sx={{ lineHeight: 1.35 }}
                                                variant="body2">
                                                { isAnswerMatch &&
                                                    renderHighlightedText(item.subtitle, query) }
                                                { !isAnswerMatch && item.subtitle }
                                            </Typography>
                                        </Box>
                                        <ChevronRightIcon
                                            fontSize="small"
                                            sx={{ color: 'text.disabled', flexShrink: 0 }} />
                                    </ResultRow>
                                );
                            }) }
                        </ResultsList>
                        <OverlayFooter>
                            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                                <Typography color="textSecondary" variant="caption">
                                    <KbdKey>↑↓</KbdKey> Move
                                </Typography>
                                <Typography color="textSecondary" variant="caption">
                                    <KbdKey>↵</KbdKey> Open
                                </Typography>
                                <Typography color="textSecondary" variant="caption">
                                    <KbdKey>Esc</KbdKey> Close
                                </Typography>
                            </Stack>
                            <Typography
                                color="textSecondary"
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                                variant="caption">
                                {pluralize(results.length, 'result')}
                            </Typography>
                        </OverlayFooter>
                    </> }
            </OverlaySurface>
        </Popper>
    );
}

interface ResultRowProps {
    active: boolean;
    striped: boolean;
}

const isResultRowProp = (prop: PropertyKey) => prop !== 'active' && prop !== 'striped';

function debossedHatch(color: string): string {
    return (
        `repeating-linear-gradient(-45deg, ${color}, ${color} 4px, ` +
        'transparent 4px, transparent 12px)'
    );
}

const OverlaySurface = styled(Paper)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.dock,
    borderRadius: theme.shape.borderRadius,
    overflow: 'hidden',
    ...floatingPillShadow(theme, 'nav'),
}));

const ResultsList = styled(Box)(({ theme }) => ({
    maxHeight: 'min(55dvh, 380px)',
    overflowY: 'auto',
    overscrollBehavior: 'contain',
    paddingBottom: theme.spacing(0.5),
    paddingTop: theme.spacing(0.5),

    [theme.breakpoints.up('md')]: {
        maxHeight: 'min(65dvh, 460px)',
    },
}));

const ResultRow = styled(ButtonBase, {
    shouldForwardProp: isResultRowProp,
})<ResultRowProps>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const lightStripe = mixColor(palette.text.primary, 3.2);
    const darkStripe = mixColor(palette.common.black, 7.5);

    return {
        alignItems: 'center',
        color: palette.text.primary,
        display: 'flex',
        gap: theme.spacing(1.5),
        padding: theme.spacing(1, 1.75),
        textAlign: 'left',
        textDecoration: 'none',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',

        '&:hover': {
            backgroundColor: palette.action.hover,
        },

        variants: [
            {
                props: { active: true },
                style: {
                    backgroundColor: mixColor(palette.primary.main, 14),
                    '&:hover': {
                        backgroundColor: mixColor(palette.primary.main, 18),
                    },
                },
            },
            {
                props: { striped: true },
                style: {
                    backgroundImage: debossedHatch(lightStripe),
                    ...theme.applyStyles('dark', {
                        backgroundImage: debossedHatch(darkStripe),
                    }),
                },
            },
        ],
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<ResultRowProps>>;

const MatchHighlight = styled('span')(({ theme }) => ({
    color: (theme.vars || theme).palette.primary.main,
    fontWeight: 700,
}));

const ShiftLeadingContainer = styled(Box)({
    display: 'inline-flex',
    position: 'relative',
});

const ShiftTeamBadge = styled(Box)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.dock,
    borderRadius: '50%',
    bottom: -2,
    display: 'inline-flex',
    padding: 2,
    position: 'absolute',
    right: -2,
}));

const EmptySearchBadge = styled(Box)(({ theme }) => ({
    alignItems: 'center',
    backgroundColor: (theme.vars || theme).palette.action.hover,
    borderRadius: '50%',
    color: (theme.vars || theme).palette.text.secondary,
    display: 'inline-flex',
    height: 40,
    justifyContent: 'center',
    width: 40,
}));

const OverlayFooter = styled(Box)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        alignItems: 'center',
        borderTop: `1px solid ${mixColor(palette.divider, 65)}`,
        display: 'none',
        justifyContent: 'space-between',
        padding: theme.spacing(1, 1.75),
        [theme.breakpoints.up('md')]: {
            display: 'flex',
        },
    };
});

const KbdKey = styled('kbd')(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: palette.action.hover,
        border: `1px solid ${mixColor(palette.divider, 80)}`,
        borderRadius: 4,
        fontFamily: 'inherit',
        fontSize: '0.75rem',
        marginRight: theme.spacing(0.5),
        padding: '1px 5px',
    };
});
