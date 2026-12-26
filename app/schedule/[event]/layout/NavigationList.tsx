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

import type { SecondaryNavigationData, SecondaryNavigationId } from '../lib/navigationTypes';
import { Badge } from '../components/Badge';
import { NavigationLink } from './NavigationItem';
import { getSchedulePath, isNavigationPathActive,
    kSecondaryNavigationItems } from '../lib/navigationTypes';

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

    const presentation: Record<SecondaryNavigationId, {
        activeIcon: React.ReactNode;
        icon: React.ReactNode;
        trailing?: React.ReactNode;
        visible: boolean;
    }> = {
        'duty-book': {
            activeIcon: <BookIcon fontSize="small" />,
            icon: <BookOutlinedIcon fontSize="small" />,
            trailing: dutyBookBadge,
            visible: hasDutyBook,
        },
        'help-requests': {
            activeIcon: <NotListedLocationIcon fontSize="small" />,
            icon: <NotListedLocationOutlinedIcon fontSize="small" />,
            trailing: helpRequestsBadge,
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
                        trailing={meta.trailing} />
                );
            }) }
        </>
    );
}
