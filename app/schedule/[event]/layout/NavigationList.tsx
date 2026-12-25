// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import BookIcon from '@mui/icons-material/Book';
import BookOutlinedIcon from '@mui/icons-material/BookOutlined';
import GroupIcon from '@mui/icons-material/Group';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import InfoIcon from '@mui/icons-material/Info';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import NotListedLocationIcon from '@mui/icons-material/NotListedLocation';
import NotListedLocationOutlinedIcon from '@mui/icons-material/NotListedLocationOutlined';

import type { SecondaryNavigationData } from '../lib/navigationTypes';
import { Badge } from '../components/Badge';
import { NavigationLink } from './NavigationItem';
import { getSchedulePath, isNavigationPathActive } from '../lib/navigationTypes';

/**
 * Props accepted by the <SecondaryNavigationItems> component.
 */
interface SecondaryNavigationItemsProps {
    data: SecondaryNavigationData;
    onNavigate?: () => void;
    relativePathname: string;
}

/**
 * Renders the secondary schedule routes (Duty book, Help requests, Knowledge base, and Volunteers)
 * shared between the desktop sidebar and mobile More bottom sheet.
 */
export function SecondaryNavigationItems(props: SecondaryNavigationItemsProps) {
    const { data, onNavigate, relativePathname } = props;
    const {
        eventSlug, hasDutyBook, hasHelpRequests, hasKnowledgeBase, pendingHelpRequests,
        unreadDutyBook,
    } = data;

    const dutyBookSelected = isNavigationPathActive(relativePathname, '/duty-book');
    const helpRequestsSelected = isNavigationPathActive(relativePathname, '/help-requests');

    const dutyBookBadge = (unreadDutyBook ?? 0) > 0 ? (
        <Badge
            count={unreadDutyBook}
            severity={dutyBookSelected ? 'primary' : 'secondary'}
            surface={dutyBookSelected ? 'secondary' : 'shell'} />
    ) : undefined;

    const helpRequestsBadge = (pendingHelpRequests ?? 0) > 0 ? (
        <Badge
            animation="pulse"
            count={pendingHelpRequests}
            severity="error"
            surface={helpRequestsSelected ? 'secondary' : 'shell'} />
    ) : undefined;

    const secondaryLinks = [
        {
            activeIcon: <BookIcon fontSize="small" />,
            icon: <BookOutlinedIcon fontSize="small" />,
            label: 'Duty book',
            segment: '/duty-book',
            trailing: dutyBookBadge,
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
