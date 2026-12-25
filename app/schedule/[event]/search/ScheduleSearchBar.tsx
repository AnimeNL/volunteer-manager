// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useDeferredValue, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import Box from '@mui/material/Box';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import InputBase, { inputBaseClasses } from '@mui/material/InputBase';
import SearchIcon from '@mui/icons-material/Search';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import type { SearchEngine } from './SearchEngine';
import type { SearchLoadError } from './SearchClientCache';
import { SearchClientCache } from './SearchClientCache';
import { SearchOverlay } from './SearchOverlay';
import { getSearchOptionId } from './SearchResultRow';
import { mixColor } from '../lib/scheduleStyles';

import { kHeaderBarHeightPx, kPillBorderRadius } from '../Constants';

/**
 * Props accepted by `<ScheduleSearchBar>`.
 */
interface ScheduleSearchBarProps {
    checkInRateSeconds: number;
    eventSlug: string;
    hasTicket: boolean;
    searchEnabled: boolean;
    timeOffsetMs?: number;
}

/**
 * Full-pill M3 Expressive search bar with `Ctrl+F` shortcut, keyboard navigation, and detached
 * `<SearchOverlay>` results popover.
 */
export function ScheduleSearchBar(props: ScheduleSearchBarProps) {
    const { checkInRateSeconds, eventSlug, hasTicket, searchEnabled, timeOffsetMs = 0 } = props;

    const router = useRouter();
    const pathname = usePathname();
    const listboxId = useId();
    const inputRef = useRef<HTMLInputElement>(null);

    const activeScope = `${eventSlug}:${hasTicket}:${searchEnabled}`;
    const cachedEngine = searchEnabled
        ? SearchClientCache.getInstance().get(eventSlug, hasTicket)
        : undefined;

    const [ dockElement, setDockElement ] = useState<HTMLElement | null>(null);
    const [ query, setQuery ] = useState<string>('');
    const [ focused, setFocused ] = useState<boolean>(false);
    const [ activeIndex, setActiveIndex ] = useState<number>(0);
    const [ loadingScope, setLoadingScope ] = useState<string | undefined>();
    const [ prevPathname, setPrevPathname ] = useState<string>(pathname);
    const [ prevSearchEnabled, setPrevSearchEnabled ] = useState<boolean>(searchEnabled);
    const [ engineState, setEngineState ] = useState<{
        engine?: SearchEngine;
        error?: SearchLoadError;
        scope: string;
    }>(() => ({ engine: cachedEngine, scope: activeScope }));

    if (pathname !== prevPathname || searchEnabled !== prevSearchEnabled) {
        setPrevPathname(pathname);
        setPrevSearchEnabled(searchEnabled);
        setFocused(false);
        setQuery('');
        setActiveIndex(0);
    }

    const searchEngine = searchEnabled
        ? (engineState.scope === activeScope ? engineState.engine : cachedEngine)
        : undefined;
    const loadError = searchEnabled && !searchEngine && engineState.scope === activeScope
        ? engineState.error
        : undefined;
    const loading = searchEnabled && loadingScope === activeScope;

    async function warmSearchIndex() {
        if (!searchEnabled)
            return;

        const cache = SearchClientCache.getInstance();
        const cached = cache.get(eventSlug, hasTicket);
        const requestScope = activeScope;

        if (cached)
            setEngineState({ engine: cached, scope: requestScope });
        else
            setLoadingScope(requestScope);

        try {
            const result = await cache.ensure({ checkInRateSeconds, eventSlug, hasTicket });
            setEngineState({ engine: result.engine, error: result.error, scope: requestScope });
        } finally {
            setLoadingScope(current => current === requestScope ? undefined : current);
        }
    }

    const handleDocumentKeyDown = useEffectEvent((event: KeyboardEvent) => {
        if (event.defaultPrevented || event.altKey || event.shiftKey)
            return;
        if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'f')
            return;

        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        void warmSearchIndex();
    });

    useEffect(() => {
        if (!searchEnabled)
            return;

        document.addEventListener('keydown', handleDocumentKeyDown);
        return () => document.removeEventListener('keydown', handleDocumentKeyDown);
    }, [ searchEnabled ]);

    const deferredQuery = useDeferredValue(query);
    const results = searchEnabled && searchEngine
        ? searchEngine.search(deferredQuery, Date.now() + timeOffsetMs)
        : [];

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
        if (searchEnabled && !searchEngine && !loading && !loadError)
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

    const dock = (
        <SearchDock
            aria-disabled={!searchEnabled || undefined}
            disabled={!searchEnabled}
            onClick={searchEnabled ? () => inputRef.current?.focus() : undefined}
            onMouseDown={searchEnabled ? handleDockMouseDown : undefined}
            onMouseEnter={searchEnabled ? () => {
                if (!loadError)
                    void warmSearchIndex();
            } : undefined}
            onPointerDown={searchEnabled ? () => void warmSearchIndex() : undefined}
            ref={setDockElement}
            role="search">
            <SearchIcon
                fontSize="small"
                sx={{
                    color: searchEnabled ? 'text.secondary' : 'text.disabled',
                    flexShrink: 0,
                }} />
            <InputBase
                disabled={!searchEnabled}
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
                placeholder={
                    searchEnabled ? 'Search shifts, events, volunteers…' : 'Search unavailable'
                }
                sx={{ [`& .${inputBaseClasses.input}`]: { p: 0 } }}
                value={query} />
            { searchEnabled && query.length > 0 &&
                <IconButton
                    aria-label="Clear search"
                    onClick={handleClear}
                    onMouseDown={event => event.preventDefault()}
                    size="small"
                    sx={{ color: 'text.secondary' }}>
                    <CloseIcon fontSize="small" />
                </IconButton> }
        </SearchDock>
    );

    return (
        <>
            { searchEnabled && dock }
            { !searchEnabled &&
                <Tooltip title="Search isn’t available on this page">
                    {dock}
                </Tooltip> }

            <SearchOverlay
                activeIndex={safeActiveIndex}
                anchorEl={dockElement}
                error={loadError}
                listboxId={listboxId}
                loading={loading}
                onActiveIndexChange={setActiveIndex}
                onRetry={() => void warmSearchIndex()}
                onSelect={closeAndResetSearch}
                open={overlayOpen}
                query={deferredQuery}
                results={results} />
        </>
    );
}

const SearchDock = styled(Box, {
    shouldForwardProp: prop => prop !== 'disabled',
})<{ disabled: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.m3.dock,
        borderRadius: kPillBorderRadius,
        boxShadow: `0 1px 2px ${mixColor(palette.common.black, 5)}`,
        color: palette.text.primary,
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

        variants: [
            {
                props: { disabled: false },
                style: {
                    cursor: 'text',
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
