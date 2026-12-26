// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';

import type { ExtendButtonBase } from '@mui/material/ButtonBase';
import type { ListItemButtonTypeMap } from '@mui/material/ListItemButton';
import BookIcon from '@mui/icons-material/Book';
import BookOutlinedIcon from '@mui/icons-material/BookOutlined';
import GroupIcon from '@mui/icons-material/Group';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import InfoIcon from '@mui/icons-material/Info';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ListItemButton, { listItemButtonClasses } from '@mui/material/ListItemButton';
import ListItemIcon, { listItemIconClasses } from '@mui/material/ListItemIcon';
import ListItemText, { listItemTextClasses } from '@mui/material/ListItemText';
import NotListedLocationIcon from '@mui/icons-material/NotListedLocation';
import NotListedLocationOutlinedIcon from '@mui/icons-material/NotListedLocationOutlined';
import { styled } from '@mui/material/styles';

import type { NavigationShiftStatus, SecondaryNavigationData,
    SecondaryNavigationId } from '../lib/navigationTypes';
import { Badge } from '../components/Badge';
import { getSchedulePath, isNavigationPathActive,
    kSecondaryNavigationItems } from '../lib/navigationTypes';
import { mixColor, omitProps } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/** Shared badge animation and severity per live shift status across desktop and mobile nav. */
export const kShiftStatusStyles: Record<NavigationShiftStatus, {
    animation: 'breathe' | 'none' | 'pulse';
    severity: 'success' | 'warning';
}> = {
    active: { animation: 'breathe', severity: 'success' },
    imminent: { animation: 'pulse', severity: 'warning' },
    upcoming: { animation: 'none', severity: 'warning' },
};

interface NavigationLinkProps {
    activeIcon?: React.ReactNode;
    hasAction?: boolean;
    href: string;
    icon: React.ReactNode;
    label: string;
    onClick?: () => void;
    selected?: boolean;
    sheet?: boolean;
    trailing?: React.ReactNode;
}

/** Single full-pill navigation link shared across the desktop sidebar and mobile More sheet. */
export function NavigationLink(props: NavigationLinkProps) {
    const icon = props.selected && props.activeIcon ? props.activeIcon : props.icon;

    return (
        <NavigationPill component={Link} hasAction={props.hasAction} href={props.href}
                        onClick={props.onClick} selected={props.selected} sheet={props.sheet}>
            <ListItemIcon>{icon}</ListItemIcon>
            <ListItemText primary={props.label} slotProps={{ primary: { variant: 'body2' } }} />
            {props.trailing}
        </NavigationPill>
    );
}

/**
 * Renders the secondary schedule routes (Duty book, Help requests, Knowledge base, and Volunteers)
 * shared between the desktop sidebar and mobile More bottom sheet.
 */
export function SecondaryNavigationItems(props: {
    data: SecondaryNavigationData;
    onNavigate?: () => void;
    relativePathname: string;
    sheet?: boolean;
}) {
    const { data, onNavigate, relativePathname, sheet } = props;
    const {
        eventSlug, hasDutyBook, hasHelpRequests, hasKnowledgeBase, pendingHelpRequests,
        unreadDutyBook,
    } = data;

    const dutyBookSelected = isNavigationPathActive(relativePathname, '/duty-book');
    const helpRequestsSelected = isNavigationPathActive(relativePathname, '/help-requests');

    const presentation: Record<SecondaryNavigationId, {
        activeIcon: React.ReactNode;
        icon: React.ReactNode;
        trailing?: React.ReactNode;
        visible: boolean;
    }> = {
        'duty-book': {
            activeIcon: <BookIcon fontSize="small" />,
            icon: <BookOutlinedIcon fontSize="small" />,
            trailing: (unreadDutyBook ?? 0) > 0 ? (
                <Badge count={unreadDutyBook}
                       severity={dutyBookSelected ? 'primary' : 'secondary'}
                       surface={dutyBookSelected ? 'secondary' : 'shell'} />
            ) : undefined,
            visible: hasDutyBook,
        },
        'help-requests': {
            activeIcon: <NotListedLocationIcon fontSize="small" />,
            icon: <NotListedLocationOutlinedIcon fontSize="small" />,
            trailing: (pendingHelpRequests ?? 0) > 0 ? (
                <Badge animation="pulse" count={pendingHelpRequests} severity="error"
                       surface={helpRequestsSelected ? 'secondary' : 'shell'} />
            ) : undefined,
            visible: hasHelpRequests,
        },
        knowledge: {
            activeIcon: <InfoIcon fontSize="small" />,
            icon: <InfoOutlinedIcon fontSize="small" />,
            visible: hasKnowledgeBase,
        },
        volunteers: {
            activeIcon: <GroupIcon fontSize="small" />,
            icon: <GroupOutlinedIcon fontSize="small" />,
            visible: true,
        },
    };

    return (
        <>
            { kSecondaryNavigationItems.filter(item => presentation[item.id].visible).map(item => {
                const meta = presentation[item.id];
                return (
                    <NavigationLink
                        key={item.segment}
                        activeIcon={meta.activeIcon}
                        href={getSchedulePath(eventSlug, item.segment)}
                        icon={meta.icon}
                        label={item.label}
                        onClick={onNavigate}
                        selected={isNavigationPathActive(relativePathname, item.segment)}
                        sheet={sheet}
                        trailing={meta.trailing} />
                );
            }) }
        </>
    );
}

/**
 * Material Design 3 full-pill navigation item shared across desktop sidebar, nested sub-menus, and
 * mobile More sheet.
 */
export const NavigationPill = styled(ListItemButton, {
    shouldForwardProp: omitProps('hasAction', 'nested', 'sheet'),
})<{ hasAction?: boolean; nested?: boolean; sheet?: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        borderRadius: kPillBorderRadius,
        color: palette.text.primary,
        marginBottom: theme.spacing(0.25),
        minHeight: 38,
        paddingBlock: theme.spacing(0.5),
        transition: theme.transitions.create([ 'background-color', 'color' ], {
            duration: theme.transitions.duration.shortest,
        }),
        [`& .${listItemIconClasses.root}`]: { color: palette.text.secondary },
        [`&.${listItemButtonClasses.selected}`]: {
            backgroundColor: palette.secondary.main,
            color: palette.secondary.contrastText,
            '&:hover': {
                backgroundColor:
                    mixColor(palette.secondary.main, 88, palette.secondary.contrastText),
            },
            [`& .${listItemIconClasses.root}`]: { color: 'inherit' },
            [`& .${listItemTextClasses.primary}`]: { fontWeight: 600 },
        },
        variants: [
            {
                props: { nested: true },
                style: {
                    color: palette.text.secondary,
                    minHeight: 32,
                    paddingBlock: theme.spacing(0.25),
                },
            },
            { props: { sheet: true }, style: { marginBottom: theme.spacing(0.5), minHeight: 44 } },
            {
                props: { hasAction: true },
                style: { marginBottom: 0, paddingRight: theme.spacing(5) },
            },
        ],
    };
}) as ExtendButtonBase<
    ListItemButtonTypeMap<{ hasAction?: boolean; nested?: boolean; sheet?: boolean }>>;
