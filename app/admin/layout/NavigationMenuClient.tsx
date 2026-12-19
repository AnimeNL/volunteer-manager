// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useEffect, useRef, useState, useTransition } from 'react';
import { usePathname } from 'next/navigation';

import Badge from '@mui/material/Badge';
import Checkbox from '@mui/material/Checkbox';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon, { listItemIconClasses } from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TuneIcon from '@mui/icons-material/Tune';
import Typography from '@mui/material/Typography';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import { styled } from '@mui/material/styles';

import type { NavigationItem, NavigationSection, NavigationSectionGroup, NavigationTopLevelItem }
    from './NavigationItem';

/**
 * Function to help determine whether the given `item` is currently active.
 */
function isNavigationItemActive(path: string, item: NavigationItem): boolean {
    const matchMode = item.urlMatchMode ?? 'prefix';
    switch (matchMode) {
        case 'prefix':
            return path.startsWith(item.urlPrefix ?? item.url);
        case 'strict':
            return path === item.url;
    }
}

/**
 * Duration, as a CSS timing unit, transitions in the menu's active state should last for.
 */
const kTransitionDuration = '0.2s';

/**
 * Type of the Server Action through which menu state can be updated.
 */
type UpdateStateServerAction = (sectionId: string, expanded: boolean) => Promise<void>;

/**
 * Props accepted by the <NavigationMenuClient> component.
 */
interface NavigationMenuClientProps {
    /**
     * Items to include in the navigation client.
     */
    items: NavigationTopLevelItem[];

    /**
     * State of the menu. Record where the key is a section ID, and the value whether it's expanded.
     */
    state: Record<string, boolean>;

    /**
     * Title of this navigation menu.
     */
    title: string;

    /**
     * Server Action through which section state will be persisted.
     */
    updateStateFn: UpdateStateServerAction;
}

/**
 * The <NavigationMenuClient> component is the client-side implementation of the menu which renders
 * it recursively, enabling nesting of the menu.
 */
export function NavigationMenuClient(props: NavigationMenuClientProps) {
    const path = usePathname();
    const containerRef = useRef<HTMLDivElement>(null);

    // Toggles the `is-taller` class when the menu exceeds the viewport height. This allows tall
    // menus to scroll inline and stick to the bottom, while short menus remain sticky at the top,
    // without introducing scrolling jank or component re-render overhead.
    useEffect(() => {
        if (!containerRef.current)
            return;

        const updateTallerClass = () => {
            if (!containerRef.current)
                return;
            const height = containerRef.current.offsetHeight;
            const viewportHeight = window.innerHeight;
            if (height > viewportHeight - 16) {
                containerRef.current.classList.add('is-taller');
            } else {
                containerRef.current.classList.remove('is-taller');
            }
        };

        const observer = new ResizeObserver(() => {
            updateTallerClass();
        });

        observer.observe(containerRef.current);
        window.addEventListener('resize', updateTallerClass);

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', updateTallerClass);
        };
    }, []);

    return (
        <NavigationMenuContainer ref={containerRef}>
            <NavigationMenuTitle variant="subtitle1">
                {props.title}
            </NavigationMenuTitle>
            <List dense>
                { props.items.map((item, index) =>
                    <NavigationTopLevelItemClient
                        key={index} item={item} path={path} state={props.state}
                        updateStateFn={props.updateStateFn} /> ) }
            </List>
        </NavigationMenuContainer>
    );
}

/**
 * Container for the <NavigationMenuClient> component. Sets the intrinsic dimensions.
 */
const NavigationMenuContainer = styled(Stack)(() => ({
    flexShrink: 0,
    width: '250px',
}));

/**
 * Title to be rendered at the top of a <NavigationMenuClient>.
 */
const NavigationMenuTitle = styled(Typography)(({ theme }) => ({
    color: theme.vars?.palette.text.primary,
    paddingLeft: theme.spacing(2),
    paddingTop: theme.spacing(2),
    fontWeight: 'bold',
}));

/**
 * Render component for a `NavigationTopLevelItem`, which can be one of many things.
 */
function NavigationTopLevelItemClient(props: {
    item: NavigationTopLevelItem,
    path: string,
    state: Record<string, boolean>,
    updateStateFn: UpdateStateServerAction,
}) {
    if ('sections' in props.item) {
        return <NavigationSectionGroupClient
            key={props.item.id} group={props.item} path={props.path} state={props.state}
            updateStateFn={props.updateStateFn} />;
    }

    if ('header' in props.item)
        return <NavigationSectionClient section={props.item} path={props.path}
                                        state={props.state} updateStateFn={props.updateStateFn} />;

    return <NavigationItemClient item={props.item} path={props.path} />;
}

/**
 * Render component for a `NavigationItem`.
 */
function NavigationItemClient(props: { item: NavigationItem, path: string }) {
    const active = isNavigationItemActive(props.path, props.item);
    return (
        <NavigationMenuListItem LinkComponent={Link} { ...{ href: props.item.url } }
                                className={ active ? 'active' : undefined }>
            <NavigationMenuListItemIcon>
                <props.item.Icon fontSize="small" />
            </NavigationMenuListItemIcon>
            <ListItemText>
                {props.item.label}
            </ListItemText>
            { (!!props.item.badge && typeof props.item.badge.value === 'number') &&
                <Badge badgeContent={props.item.badge.value} color={props.item.badge.severity} /> }
            { (!!props.item.badge && props.item.badge.value === true) &&
                <Badge variant="dot" color={ props.item.badge.severity ?? 'primary' } /> }
        </NavigationMenuListItem>
    );
}

/**
 * List item that will be shown in the navigation menu.
 */
const NavigationMenuListItem = styled(ListItemButton)(({ theme }) => ([
    {
        borderRadius: theme.vars?.shape.borderRadius,
        color: theme.vars?.palette.text.primary,
        padding: theme.spacing('3px', 3.25, '3px', 2),
        margin: theme.spacing('1px', 0),

        transition: theme.transitions.create('background-color', { duration: kTransitionDuration }),
    },
    theme.applyStyles('light', {
        '&:hover, &.active': {
            backgroundColor: theme.vars?.palette.primaryPalette[100],
        },

        [`&:hover .${listItemIconClasses.root}, &.active .${listItemIconClasses.root}`]: {
            color: theme.vars?.palette.primaryPalette[800],
        },
    }),
    theme.applyStyles('dark', {
        '&:hover, &.active': {
            backgroundColor:
                `color-mix(in oklch, ${theme.vars?.palette.primaryPalette[100]} 45%, #000)`,
        },
    }),
]));

/**
 * Icon part of a list icon to display in the menu. Has an adjusted minimum width to be slightly
 * denser compared to the default list rendering.
 */
const NavigationMenuListItemIcon = styled(ListItemIcon)(({ theme }) => ({
    minWidth: '36px',
    transition: theme.transitions.create('color', { duration: kTransitionDuration }),
}));

/**
 * Render component for a `NavigationSection`.
 */
function NavigationSectionClient(props: {
    section: NavigationSection,
    path: string,
    state: Record<string, boolean>,
    updateStateFn: UpdateStateServerAction,
}) {
    // biome-ignore lint/correctness/noUnusedVariables: update state intentionally ignored
    const [ updating, startUpdate ] = useTransition();
    const [ expanded, setExpanded ] = useState<boolean>(
        props.state[props.section.id] ?? props.section.defaultExpanded);

    function handleToggleExpanded() {
        startUpdate(async () => props.updateStateFn(props.section.id, !expanded));
        setExpanded(existingState => {
            return !existingState;
        });
    }

    return (
        <>
            <NavigationSectionDivider />
            <NavigationSectionHeader direction="row" onClick={handleToggleExpanded}>
                <NavigationSectionHeaderText
                    data-has-color={ !!props.section.color || undefined }
                    style={
                        props.section.color
                            ? { '--section-color': props.section.color } as React.CSSProperties
                            : undefined }>
                    {props.section.header}
                </NavigationSectionHeaderText>
                <ExpandMoreIcon className={ expanded ? '' : 'collapsed' } color="action"
                                fontSize="small" />
            </NavigationSectionHeader>
            <Collapse in={expanded}>
                <NavigationSectionContentAnimation>
                    { props.section.items.map((item, index) =>
                        <NavigationItemClient key={index} item={item} path={props.path} /> ) }
                </NavigationSectionContentAnimation>
            </Collapse>
        </>
    );
}

/**
 * Animation to apply to the content a navigation section when its visibility changes.
 */
const NavigationSectionContentAnimation = styled('div')(({ theme }) => ({
    transform: 'translateX(0px)',
    opacity: 1,

    '.MuiCollapse-root:not(.MuiCollapse-entered) &': {
        transform: 'translateX(8px)',
        opacity: 0,
    },

    transition: theme.transitions.create([ 'opacity', 'transform' ], {
        duration: theme.transitions.duration.standard,
        easing: 'cubic-bezier(0.15, 0.30, 0.2, 1)',
    }),
}));

/**
 * Divider to be displayed ahead of a <NavigationSectionClient>.
 */
const NavigationSectionDivider = styled(Divider)(({ theme }) => ({
    margin: theme.spacing(1.5, 2, 2, 2),
}));

/**
 * Header to be displayed as part of a <NavigationSectionClient>.
 */
const NavigationSectionHeader = styled(Stack)(({ theme }) => ({
    alignItems: 'center',
    cursor: 'pointer',
    marginBottom: theme.spacing(1),
    paddingRight: theme.spacing(2),

    '& svg.collapsed': { transform: 'rotate(180deg)' },
    '& svg': { transition: theme.transitions.create('transform') },
}));

/**
 * Text on the header to be displayed as part of a <NavigationSectionClient>.
 */
const NavigationSectionHeaderText = styled(ListSubheader)(({ theme }) => ([
    {
        backgroundColor: 'unset',
        color: theme.vars?.palette.text.secondary,
        flexGrow: 1,
        fontWeight: 'normal',
        lineHeight: 'unset',
    },
    theme.applyStyles('light', {
        '&[data-has-color]': {
            color: 'oklch(from var(--section-color) min(l, 0.67) c h)',
        },
    }),
    theme.applyStyles('dark', {
        '&[data-has-color]': {
            color: 'oklch(from var(--section-color) max(l, 0.75) c h)',
        },
    }),
]));

/**
 * Computes the combined numeric badge (if any) for a `NavigationSection`, used to surface pending
 * counts inside the multi-select dropdown menu.
 */
function getSectionBadge(section: NavigationSection)
    : { severity?: 'error' | 'success' | 'warning'; value: number } | undefined
{
    let total = 0;
    let severity: 'error' | 'success' | 'warning' | undefined;

    for (const item of section.items) {
        if (!item.badge || typeof item.badge.value !== 'number' || item.badge.value <= 0)
            continue;

        total += item.badge.value;
        if (item.badge.severity === 'error' || !severity)
            severity = item.badge.severity;
        else if (item.badge.severity === 'warning' && severity !== 'error')
            severity = 'warning';
    }

    return total > 0 ? { severity, value: total } : undefined;
}

/**
 * Render component for a `NavigationSectionGroup`. Displays a themed selector button that lets the
 * user toggle which sections appear below it, while keeping each rendered section identical to a
 * standard <NavigationSectionClient>.
 */
function NavigationSectionGroupClient(props: {
    group: NavigationSectionGroup,
    path: string,
    state: Record<string, boolean>,
    updateStateFn: UpdateStateServerAction,
}) {
    const threshold = props.group.selectorThreshold ?? 3;

    // biome-ignore lint/correctness/noUnusedVariables: update state intentionally ignored
    const [ updating, startUpdate ] = useTransition();
    const [ anchorEl, setAnchorEl ] = useState<HTMLElement | null>(null);
    const [ selected, setSelected ] = useState<Record<string, boolean>>(() =>
        Object.fromEntries(props.group.sections.map(section => [
            section.id,
            props.state[`select:${section.id}`] ?? !!section.defaultSelected,
        ])));

    if (props.group.sections.length < threshold) {
        return (
            <>
                { props.group.sections.map(section =>
                    <NavigationSectionClient
                        key={section.id} section={section} path={props.path} state={props.state}
                        updateStateFn={props.updateStateFn} /> ) }
            </>
        );
    }

    function handleToggleSelected(sectionId: string) {
        const nextSelected = !selected[sectionId];
        startUpdate(async () => props.updateStateFn(`select:${sectionId}`, nextSelected));
        setSelected(existingState => ({
            ...existingState,
            [sectionId]: nextSelected,
        }));
    }

    const totalCount = props.group.sections.length;
    const selectedCount = props.group.sections.filter(section => !!selected[section.id]).length;
    const summaryLabel = selectedCount === totalCount
        ? `All ${totalCount} ${props.group.label.plural}`
        : `${selectedCount} of ${totalCount} ${props.group.label.plural}`;

    const visibleSections = props.group.sections.filter(section =>
        !!selected[section.id] ||
        section.items.some(item => isNavigationItemActive(props.path, item)));

    return (
        <>
            <NavigationSectionDivider />
            <NavigationSectionGroupButton
                className={ anchorEl ? 'open' : undefined }
                onClick={ event => setAnchorEl(event.currentTarget) }>
                <NavigationMenuListItemIcon>
                    <TuneIcon fontSize="small" />
                </NavigationMenuListItemIcon>
                <ListItemText>
                    {summaryLabel}
                </ListItemText>
                <UnfoldMoreIcon color="action" fontSize="small" />
            </NavigationSectionGroupButton>
            <Menu
                anchorEl={anchorEl} open={!!anchorEl} onClose={ () => setAnchorEl(null) }
                anchorOrigin={{ horizontal: 'left', vertical: 'bottom' }}
                transformOrigin={{ horizontal: 'left', vertical: 'top' }}
                slotProps={{
                    list: { sx: { py: 0 } },
                    paper: { sx: { minWidth: 250, mt: 0.5 } },
                }}>
                { props.group.sections.map(section => {
                    const badge = getSectionBadge(section);
                    return (
                        <MenuItem
                            key={section.id} dense selected={!!selected[section.id]}
                            onClick={ () => handleToggleSelected(section.id) }
                            sx={{ pl: 1.5 }}>
                            <Checkbox checked={!!selected[section.id]} size="small"
                                      sx={{ p: 0.5, mr: 1.5 }} />
                            <NavigationSectionGroupOptionText
                                data-has-color={ !!section.color || undefined }
                                style={
                                    section.color
                                        ? { '--section-color': section.color } as React.CSSProperties
                                        : undefined }>
                                {section.header}
                            </NavigationSectionGroupOptionText>
                            { !!badge &&
                                <Badge badgeContent={badge.value} color={badge.severity}
                                       sx={{ ml: 2, mr: 1 }} /> }
                        </MenuItem>
                    );
                }) }
            </Menu>
            { visibleSections.map(section =>
                <NavigationSectionClient
                    key={section.id} section={section} path={props.path} state={props.state}
                    updateStateFn={props.updateStateFn} /> ) }
        </>
    );
}

/**
 * Full-width borderless selector button aligned identically to <NavigationMenuListItem>.
 */
const NavigationSectionGroupButton = styled(ListItemButton)(({ theme }) => ([
    {
        borderRadius: theme.vars?.shape.borderRadius,
        color: theme.vars?.palette.text.primary,
        padding: theme.spacing('5px', 1.75, '5px', 2),
        margin: theme.spacing('1px', 0),

        transition: theme.transitions.create('background-color', { duration: kTransitionDuration }),
    },
    theme.applyStyles('light', {
        backgroundColor: theme.vars?.palette.background.paper,
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.08)',

        '&:hover, &.open': {
            backgroundColor: theme.vars?.palette.grey[50],
        },

        '.MuiDrawer-paper &': {
            backgroundColor: theme.vars?.palette.background.default,
            boxShadow: 'none',

            '&:hover, &.open': {
                backgroundColor: theme.vars?.palette.grey[200],
            },
        },

        [`& .${listItemIconClasses.root}`]: {
            color: theme.vars?.palette.primaryPalette[800],
        },
    }),
    theme.applyStyles('dark', {
        backgroundColor:
            `color-mix(in oklch, ${theme.vars?.palette.primaryPalette[500]} 15%, transparent)`,

        '&:hover, &.open': {
            backgroundColor:
                `color-mix(in oklch, ${theme.vars?.palette.primaryPalette[500]} 24%, transparent)`,
        },

        '.MuiDrawer-paper &': {
            backgroundColor:
                `color-mix(in oklch, ${theme.vars?.palette.primaryPalette[500]} 20%, transparent)`,

            '&:hover, &.open': {
                backgroundColor:
                    `color-mix(in oklch, ${theme.vars?.palette.primaryPalette[500]} 28%, transparent)`,
            },
        },

        [`& .${listItemIconClasses.root}`]: {
            color: theme.vars?.palette.primaryPalette[300],
        },
    }),
]));

/**
 * Coloured section label rendered inside the <NavigationSectionGroupClient> dropdown menu.
 */
const NavigationSectionGroupOptionText = styled(Typography)(({ theme }) => ([
    {
        color: theme.vars?.palette.text.primary,
        flexGrow: 1,
        fontSize: '0.875rem',
    },
    theme.applyStyles('light', {
        '&[data-has-color]': {
            color: 'oklch(from var(--section-color) min(l, 0.67) c h)',
        },
    }),
    theme.applyStyles('dark', {
        '&[data-has-color]': {
            color: 'oklch(from var(--section-color) max(l, 0.75) c h)',
        },
    }),
]));
