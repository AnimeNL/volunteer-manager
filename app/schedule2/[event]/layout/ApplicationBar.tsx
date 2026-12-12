// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import Box from '@mui/material/Box';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import InputBase, { inputBaseClasses } from '@mui/material/InputBase';
import SearchIcon from '@mui/icons-material/Search';
import Stack from '@mui/material/Stack';
import { styled } from '@mui/material/styles';

import type { CompiledSearchIndex } from '../search/searchEngine';
import { SearchOverlay, getSearchOptionId } from '../search/SearchOverlay';
import { ensureScheduleSearchIndex, getCachedScheduleSearchIndex } from '../search/searchClientCache';
import { executeSearch } from '../search/searchEngine';
import { mixColor } from '../lib/scheduleStyles';

import { kHeaderBarHeightPx, kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the <ApplicationBar> component.
 */
interface ApplicationBarProps {
    /**
     * Account menu button rendered beside the search dock from the Server Component layout.
     */
    accountMenu: React.ReactNode;

    /**
     * Configured check-in cadence used as the client-side search index staleness window.
     */
    checkInRateSeconds: number;

    /**
     * Event slug currently viewed by the volunteer.
     */
    eventSlug: string;

    /**
     * Whether the signed-in volunteer has a ticket so "Your ticket" can be searched locally.
     */
    hasTicket: boolean;

    /**
     * Whether live search is active for the current visitor (requires authenticated event access).
     */
    searchEnabled: boolean;
}

/**
 * Outer M3 Expressive search pill dock and circular account button for the schedule portal.
 */
export function ApplicationBar(props: ApplicationBarProps) {
    const { accountMenu, checkInRateSeconds, eventSlug, hasTicket, searchEnabled } = props;

    const router = useRouter();
    const pathname = usePathname();
    const listboxId = useId();
    const inputRef = useRef<HTMLInputElement>(null);

    const [ dockElement, setDockElement ] = useState<HTMLElement | null>(null);
    const [ query, setQuery ] = useState<string>('');
    const [ focused, setFocused ] = useState<boolean>(false);
    const [ activeIndex, setActiveIndex ] = useState<number>(0);
    const [ loading, setLoading ] = useState<boolean>(false);
    const [ compiledIndex, setCompiledIndex ] = useState<CompiledSearchIndex | undefined>(() =>
        searchEnabled ? getCachedScheduleSearchIndex(eventSlug, hasTicket) : undefined);

    const activeScope = `${eventSlug}:${hasTicket}:${searchEnabled}`;
    const activeScopeRef = useRef<string>(activeScope);
    activeScopeRef.current = activeScope;

    useEffect(() => {
        if (!searchEnabled) {
            setCompiledIndex(undefined);
            setLoading(false);
            return;
        }

        setCompiledIndex(getCachedScheduleSearchIndex(eventSlug, hasTicket));
    }, [ eventSlug, hasTicket, searchEnabled ]);

    const prevPathnameRef = useRef<string>(pathname);
    useEffect(() => {
        if (prevPathnameRef.current === pathname)
            return;

        prevPathnameRef.current = pathname;
        setFocused(false);
        setQuery('');
        setActiveIndex(0);
    }, [ pathname ]);

    const warmSearchIndex = useCallback(async () => {
        if (!searchEnabled)
            return;

        const cached = getCachedScheduleSearchIndex(eventSlug, hasTicket);
        if (cached)
            setCompiledIndex(cached);
        else
            setLoading(true);

        const requestScope = `${eventSlug}:${hasTicket}:${searchEnabled}`;
        try {
            const fresh = await ensureScheduleSearchIndex({
                checkInRateSeconds,
                eventSlug,
                hasTicket,
            });
            if (activeScopeRef.current === requestScope)
                setCompiledIndex(fresh);
        } finally {
            if (activeScopeRef.current === requestScope)
                setLoading(false);
        }
    }, [ checkInRateSeconds, eventSlug, hasTicket, searchEnabled ]);

    useEffect(() => {
        if (!searchEnabled)
            return;

        function handleDocumentKeyDown(event: KeyboardEvent) {
            if (event.defaultPrevented || event.altKey || event.shiftKey)
                return;
            if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'f')
                return;

            event.preventDefault();
            inputRef.current?.focus();
            inputRef.current?.select();
            void warmSearchIndex();
        }

        document.addEventListener('keydown', handleDocumentKeyDown);
        return () => document.removeEventListener('keydown', handleDocumentKeyDown);
    }, [ searchEnabled, warmSearchIndex ]);

    const deferredQuery = useDeferredValue(query);
    const results = useMemo(() => {
        if (!searchEnabled || !compiledIndex)
            return [];

        return executeSearch(compiledIndex, deferredQuery);
    }, [ compiledIndex, deferredQuery, searchEnabled ]);

    const overlayOpen = searchEnabled && focused && deferredQuery.trim().length > 0;
    const safeActiveIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : -1;
    const activeDescendantId = overlayOpen && safeActiveIndex >= 0
        ? getSearchOptionId(listboxId, safeActiveIndex)
        : undefined;

    function closeAndResetSearch() {
        setFocused(false);
        setQuery('');
        setActiveIndex(0);
        inputRef.current?.blur();
    }

    function handleQueryChange(event: React.ChangeEvent<HTMLInputElement>) {
        setQuery(event.target.value);
        setActiveIndex(0);
        if (searchEnabled && !compiledIndex && !loading)
            void warmSearchIndex();
    }

    function handleClear(event: React.MouseEvent) {
        event.stopPropagation();
        setQuery('');
        setActiveIndex(0);
        inputRef.current?.focus();
    }

    function handleDockMouseDown(event: React.MouseEvent) {
        const input = inputRef.current;
        if (input && document.activeElement === input && event.target !== input)
            event.preventDefault();
    }

    function handleInputFocus() {
        setFocused(true);
        void warmSearchIndex();
    }

    function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (overlayOpen && results.length > 0) {
            if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex(current => (current + 1) % results.length);
                return;
            }
            if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex(current => (current - 1 + results.length) % results.length);
                return;
            }
            if (event.key === 'Enter' && safeActiveIndex >= 0) {
                const selected = results[safeActiveIndex];
                if (selected) {
                    event.preventDefault();
                    closeAndResetSearch();
                    router.push(selected.href);
                    return;
                }
            }
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            if (query.length > 0) {
                setQuery('');
                setActiveIndex(0);
            } else {
                setFocused(false);
                inputRef.current?.blur();
            }
        }
    }

    return (
        <Stack component="header" direction="row" spacing={1.5} sx={{
            alignItems: 'center',
            flexShrink: 0,
            px: { xs: 1.5, md: 0 },
            pt: { xs: 'calc(12px + env(safe-area-inset-top, 0px))', md: 0 },
            viewTransitionName: 'schedule-header',
        }}>
            <SearchDock
                onClick={() => inputRef.current?.focus()}
                onMouseDown={handleDockMouseDown}
                onMouseEnter={() => void warmSearchIndex()}
                onPointerDown={() => void warmSearchIndex()}
                ref={setDockElement}
                role="search">
                <SearchIcon fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
                <InputBase
                    fullWidth
                    inputProps={{
                        'aria-activedescendant': activeDescendantId,
                        'aria-autocomplete': 'list',
                        'aria-controls': overlayOpen ? listboxId : undefined,
                        'aria-expanded': overlayOpen,
                        'aria-label': 'Search schedule',
                        role: 'combobox',
                    }}
                    inputRef={inputRef}
                    onBlur={() => setFocused(false)}
                    onChange={handleQueryChange}
                    onFocus={handleInputFocus}
                    onKeyDown={handleInputKeyDown}
                    placeholder="Search shifts, events, volunteers…"
                    sx={{ [`& .${inputBaseClasses.input}`]: { p: 0 } }}
                    value={query} />
                { query.length > 0 &&
                    <IconButton
                        aria-label="Clear search"
                        onClick={handleClear}
                        onMouseDown={event => event.preventDefault()}
                        size="small"
                        sx={{ color: 'text.secondary' }}>
                        <CloseIcon fontSize="small" />
                    </IconButton> }
            </SearchDock>

            <SearchOverlay
                activeIndex={safeActiveIndex}
                anchorEl={dockElement}
                listboxId={listboxId}
                loading={loading}
                onActiveIndexChange={setActiveIndex}
                onSelect={closeAndResetSearch}
                open={overlayOpen}
                query={deferredQuery}
                results={results} />

            {accountMenu}
        </Stack>
    );
}

/**
 * Full-pill M3 Expressive search bar dock.
 */
const SearchDock = styled(Box)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.m3.dock,
        borderRadius: kPillBorderRadius,
        boxShadow: `0 1px 2px ${mixColor(palette.common.black, 5)}`,
        color: palette.text.primary,
        cursor: 'text',
        display: 'flex',
        flex: '1 1 auto',
        gap: theme.spacing(1),
        height: kHeaderBarHeightPx,
        minWidth: 0,
        overflow: 'hidden',
        paddingLeft: theme.spacing(1.75),
        paddingRight: theme.spacing(1),
        transition: theme.transitions.create([ 'background-color', 'box-shadow' ], {
            duration: theme.transitions.duration.short,
        }),

        ...theme.applyStyles('dark', {
            boxShadow: `0 0 0 1px ${mixColor(palette.divider, 65)}`,
        }),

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
    };
});
