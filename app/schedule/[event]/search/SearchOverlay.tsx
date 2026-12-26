// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CloudOffOutlinedIcon from '@mui/icons-material/CloudOffOutlined';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Popper from '@mui/material/Popper';
import SearchIcon from '@mui/icons-material/Search';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { SearchLoadError } from './SearchClientCache';
import type { SearchResultItem } from './searchTypes';
import { IconBadge } from '../components/IconBadge';
import { SearchResultRow, getSearchOptionId, prepareHighlightQuery } from './SearchResultRow';
import { floatingPillShadow, mixColor } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

import { kSheetBorderRadiusPx } from '../Constants';

/**
 * Maximum number of search results shown after expanding the overlay via “Show more”.
 */
export const kSearchExpandedLimit = 20;

const kKeyboardHints = [ [ '↑↓', 'Move' ], [ '↵', 'Open' ], [ 'Esc', 'Close' ] ] as const;

/**
 * Props accepted by the `<SearchOverlay>` component.
 */
interface SearchOverlayProps {
    activeIndex: number;
    anchorEl: HTMLElement | null;
    error?: SearchLoadError;
    listboxId: string;
    loading: boolean;
    onActiveIndexChange: (index: number) => void;
    onRetry?: () => void;
    onSelect: (href: string) => void;
    onShowMore?: () => void;
    open: boolean;
    query: string;
    results: readonly SearchResultItem[];
    totalCount?: number;
}

/**
 * Material Design 3 detached search results popover anchored beneath `<ScheduleSearchBar>`.
 */
export function SearchOverlay(props: SearchOverlayProps) {
    const {
        activeIndex,
        anchorEl,
        error,
        listboxId,
        loading,
        onActiveIndexChange,
        onRetry,
        onSelect,
        onShowMore,
        open,
        query,
        results,
        totalCount,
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
    const highlightQuery = prepareHighlightQuery(query);
    const effectiveTotal = totalCount ?? results.length;
    const remainingCount = Math.max(
        0, Math.min(kSearchExpandedLimit, effectiveTotal) - results.length);
    const footerSummary = effectiveTotal > results.length
        ? `Showing ${results.length} of ${effectiveTotal} results`
        : pluralize(results.length, 'result');

    let errorCopy: { body: string; canRetry: boolean; title: string } | undefined;
    if (error === 'unauthorized') {
        errorCopy = {
            body: 'Sign in again to search the schedule.',
            canRetry: false,
            title: 'Search unavailable',
        };
    } else if (error) {
        errorCopy = {
            body: 'Check your connection and try again.',
            canRetry: true,
            title: 'Couldn’t load search',
        };
    }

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
                    <Typography color="textSecondary" sx={{ p: 2 }} variant="body2">
                        Loading search index…
                    </Typography> }

                { !loading && !results.length && !!errorCopy &&
                    <OverlayStatus
                        body={errorCopy.body}
                        icon={ <CloudOffOutlinedIcon fontSize="small" /> }
                        title={errorCopy.title}
                        tone="warning">
                        { errorCopy.canRetry && !!onRetry &&
                            <Button
                                color="secondary"
                                onClick={onRetry}
                                onMouseDown={event => event.preventDefault()}
                                size="small"
                                sx={{ mt: 0.75 }}
                                variant="contained">
                                Try again
                            </Button> }
                    </OverlayStatus> }

                { !loading && !results.length && !errorCopy &&
                    <OverlayStatus
                        body="Try a volunteer’s name, event, location, or FAQ keyword."
                        icon={ <SearchIcon fontSize="small" /> }
                        title={`No matches for “${trimmedQuery}”`}
                        tone="muted" /> }

                { results.length > 0 &&
                    <>
                        <ResultsList id={listboxId} role="listbox">
                            { results.map((item, index) => (
                                <SearchResultRow
                                    key={item.id}
                                    active={index === activeIndex}
                                    highlightQuery={highlightQuery}
                                    id={getSearchOptionId(listboxId, index)}
                                    item={item}
                                    onHover={() => onActiveIndexChange(index)}
                                    onSelect={onSelect} />
                            )) }
                        </ResultsList>
                        { remainingCount > 0 && !!onShowMore &&
                            <Box sx={{ px: 1, pb: 0.75 }}>
                                <Button
                                    color="secondary"
                                    fullWidth
                                    onClick={onShowMore}
                                    onMouseDown={event => event.preventDefault()}
                                    size="small"
                                    variant="text">
                                    Show {pluralize(remainingCount, 'more result')}
                                </Button>
                            </Box> }
                        <OverlayFooter>
                            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                                { kKeyboardHints.map(([ key, label ]) => (
                                    <Typography color="textSecondary" key={key} variant="caption">
                                        <KbdKey>{key}</KbdKey> {label}
                                    </Typography>
                                )) }
                            </Stack>
                            <Typography color="textSecondary" variant="caption">
                                {footerSummary}
                            </Typography>
                        </OverlayFooter>
                    </> }
            </OverlaySurface>
        </Popper>
    );
}

function OverlayStatus(props: React.PropsWithChildren<{
    body: string;
    icon: React.ReactNode;
    title: string;
    tone: 'muted' | 'warning';
}>) {
    return (
        <Stack spacing={0.75} sx={{ alignItems: 'center', p: 3 }}>
            <IconBadge size="sm" tone={props.tone}>{props.icon}</IconBadge>
            <Typography sx={{ fontWeight: 500, textAlign: 'center' }} variant="body2">
                {props.title}
            </Typography>
            <Typography color="textSecondary" sx={{ textAlign: 'center' }} variant="caption">
                {props.body}
            </Typography>
            {props.children}
        </Stack>
    );
}

const OverlaySurface = styled(Paper)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.dock,
    borderRadius: kSheetBorderRadiusPx,
    overflow: 'hidden',
    ...floatingPillShadow(theme, 'nav'),
}));

const ResultsList = styled(Box)(({ theme }) => ({
    maxHeight: 'min(55dvh, 380px)',
    overflowY: 'auto',
    overscrollBehavior: 'contain',
    padding: theme.spacing(0.5),

    [theme.breakpoints.up('md')]: {
        maxHeight: 'min(65dvh, 460px)',
    },
}));

const OverlayFooter = styled(Box)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        alignItems: 'center',
        borderTop: `1px solid ${mixColor(palette.divider, 65)}`,
        display: 'none',
        justifyContent: 'space-between',
        padding: theme.spacing(1, 1.5),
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
        fontSize: 'inherit',
        marginRight: theme.spacing(0.5),
        padding: theme.spacing(0.125, 0.625),
    };
});
