// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import BookIcon from '@mui/icons-material/Book';
import BookOutlinedIcon from '@mui/icons-material/BookOutlined';
import Box from '@mui/material/Box';
import GroupIcon from '@mui/icons-material/Group';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import InfoIcon from '@mui/icons-material/Info';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import NotListedLocationIcon from '@mui/icons-material/NotListedLocation';
import NotListedLocationOutlinedIcon from '@mui/icons-material/NotListedLocationOutlined';

import type { NavigationData } from '../lib/navigationTypes';
import { NavigationLink } from './NavigationItem';
import { getSchedulePath, isNavigationPathActive } from '../lib/navigationTypes';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the <SecondaryNavigationItems> component.
 */
interface SecondaryNavigationItemsProps {
    data: NavigationData;
    onNavigate?: () => void;
    relativePathname: string;
}

/**
 * Renders the secondary schedule routes (Duty book, Help requests, Knowledge base, and Volunteers)
 * shared between the desktop sidebar and mobile More bottom sheet.
 */
export function SecondaryNavigationItems(props: SecondaryNavigationItemsProps) {
    const { data, onNavigate, relativePathname } = props;
    const { eventSlug, hasDutyBook, hasHelpRequests, hasKnowledgeBase, pendingHelpRequests } = data;

    let helpRequestsBadge: React.ReactNode;
    if ((pendingHelpRequests ?? 0) > 0) {
        helpRequestsBadge = (
            <Box
                component="span"
                sx={{
                    alignItems: 'center',
                    backgroundColor: 'error.main',
                    borderRadius: kPillBorderRadius,
                    color: 'error.contrastText',
                    display: 'inline-flex',
                    fontSize: '0.6875rem',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    justifyContent: 'center',
                    lineHeight: 1.2,
                    minWidth: 18,
                    px: 0.75,
                    py: 0.25,
                }}>
                {pendingHelpRequests}
            </Box>
        );
    }

    const secondaryLinks = [
        {
            activeIcon: <BookIcon fontSize="small" />,
            icon: <BookOutlinedIcon fontSize="small" />,
            label: 'Duty book',
            segment: '/duty-book',
            visible: hasDutyBook,
        },
        {
            activeIcon: <NotListedLocationIcon fontSize="small" />,
            icon: <NotListedLocationOutlinedIcon fontSize="small" />,
            label: 'Help requests',
            segment: '/help-requests',
            trailing: helpRequestsBadge,
            visible: hasHelpRequests,
        },
        {
            activeIcon: <InfoIcon fontSize="small" />,
            icon: <InfoOutlinedIcon fontSize="small" />,
            label: 'Knowledge base',
            segment: '/knowledge',
            visible: hasKnowledgeBase,
        },
        {
            activeIcon: <GroupIcon fontSize="small" />,
            icon: <GroupOutlinedIcon fontSize="small" />,
            label: 'Volunteers',
            segment: '/volunteers',
            visible: true,
        },
    ];

    return (
        <>
            { secondaryLinks.filter(link => link.visible).map(link => (
                <NavigationLink
                    key={link.segment}
                    activeIcon={link.activeIcon}
                    href={getSchedulePath(eventSlug, link.segment)}
                    icon={link.icon}
                    label={link.label}
                    onClick={onNavigate}
                    selected={isNavigationPathActive(relativePathname, link.segment)}
                    trailing={link.trailing} />
            )) }
        </>
    );
}
