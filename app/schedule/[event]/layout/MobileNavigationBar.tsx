// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useState } from 'react';
import { usePathname } from 'next/navigation';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import AppsIcon from '@mui/icons-material/Apps';
import ButtonBase from '@mui/material/ButtonBase';
import EventNoteIcon from '@mui/icons-material/EventNote';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import HomeIcon from '@mui/icons-material/Home';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { MobileNavigationTab, NavigationShiftStatus,
    SecondaryNavigationData } from '../lib/navigationTypes';
import { Badge } from '../components/Badge';
import { EmergencyContactDialog } from '../components/EventBannerChrome';
import { MobileMoreSheet } from './MobileMoreSheet';
import { floatingPillShadow } from '../lib/scheduleStyles';
import { getActiveMobileTab, getRelativeNavigationPath,
    getSchedulePath } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the route-aware <MobileNavigationBar> client component.
 */
interface MobileNavigationBarProps {
    data?: SecondaryNavigationData;
}

/**
 * Route-aware mobile floating pill bar hidden when `data` is unavailable (e.g. 401/403/404
 * pages), rendering active-only labels and the `<MobileMoreSheet>` bottom drawer.
 */
export function MobileNavigationBar(props: MobileNavigationBarProps) {
    if (!props.data)
        return null;

    return <MobileNavigationBarContent data={props.data} />;
}

/**
 * Renders the mobile floating navigation pill bar, More sheet, and direct emergency dialog once
 * authenticated navigation data is available.
 */
function MobileNavigationBarContent(props: { data: SecondaryNavigationData }) {
    const { data } = props;
    const pathname = usePathname();

    const [ helpOpen, setHelpOpen ] = useState<boolean>(false);
    const [ moreOpen, setMoreOpen ] = useState<boolean>(false);

    const slug = data.eventSlug;
    const relativePathname = getRelativeNavigationPath(pathname, slug);
    const activeTab = getActiveMobileTab(relativePathname);
    const displayTab = moreOpen ? 'more' : activeTab;
    const pendingHelpRequests = data.pendingHelpRequests ?? 0;
    const unreadDutyBook = data.unreadDutyBook ?? 0;
    const shiftStatus = data.shiftStatus;
    const shiftBadgeConfig = shiftStatus ? kMobileShiftBadgeConfig[shiftStatus] : undefined;

    const moreDetailParts: string[] = [];
    if (pendingHelpRequests > 0)
        moreDetailParts.push(pluralize(pendingHelpRequests, 'pending help request'));
    if (unreadDutyBook > 0) {
        moreDetailParts.push(
            pluralize(unreadDutyBook, 'unread duty book entry', 'unread duty book entries'));
    }

    const moreAriaLabel = moreDetailParts.length > 0
        ? `More (${moreDetailParts.join(', ')})`
        : undefined;

    const moreBadge = pendingHelpRequests > 0 ? (
        <Badge
            animation="pulse"
            count={pendingHelpRequests}
            max={9}
            severity="error"
            surface={displayTab === 'more' ? 'secondary' : 'floatingNav'}>
            <AppsIcon fontSize="small" />
        </Badge>
    ) : unreadDutyBook > 0 ? (
        <Badge
            count={unreadDutyBook}
            max={9}
            severity={displayTab === 'more' ? 'primary' : 'secondary'}
            surface={displayTab === 'more' ? 'secondary' : 'floatingNav'}>
            <AppsIcon fontSize="small" />
        </Badge>
    ) : (
        <AppsIcon fontSize="small" />
    );

    const tabs: {
        ariaLabel?: string;
        icon: React.ReactNode;
        id: MobileNavigationTab;
        label: string;
        segment?: string;
    }[] = [
        {
            id: 'overview',
            label: 'Overview',
            segment: '',
            icon: displayTab === 'overview'
                ? <HomeIcon fontSize="small" />
                : <HomeOutlinedIcon fontSize="small" />,
        },
        {
            id: 'schedule',
            label: 'Schedule',
            ariaLabel: shiftBadgeConfig?.ariaLabel ?? 'Your schedule',
            segment: '/schedule',
            icon: (
                <Badge
                    animation={shiftBadgeConfig?.animation ?? 'none'}
                    severity={shiftBadgeConfig?.severity ?? 'warning'}
                    surface={displayTab === 'schedule' ? 'secondary' : 'floatingNav'}
                    variant="dot"
                    visible={!!shiftStatus}>
                    <AccessTimeIcon fontSize="small" />
                </Badge>
            ),
        },
        {
            id: 'areas',
            label: 'Events',
            segment: '/areas',
            icon: displayTab === 'areas'
                ? <EventNoteIcon fontSize="small" />
                : <EventNoteOutlinedIcon fontSize="small" />,
        },
        {
            id: 'more',
            label: 'More',
            ariaLabel: moreAriaLabel,
            icon: moreBadge,
        },
    ];

    return (
        <>
            <Stack direction="row" sx={{
                bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
                display: { xs: 'flex', md: 'none' },
                justifyContent: 'center',
                left: 0,
                pointerEvents: 'none',
                position: 'fixed',
                right: 0,
                viewTransitionName: 'schedule-mobile-nav',
                zIndex: 'appBar',
            }}>
                <FloatingPill component="nav" aria-label="Primary navigation" elevation={0}>
                    { tabs.map(tab => {
                        const active = displayTab === tab.id;
                        const href = tab.segment !== undefined
                            ? getSchedulePath(slug, tab.segment)
                            : undefined;
                        const handleMore = tab.id === 'more'
                            ? () => setMoreOpen(true)
                            : undefined;

                        return (
                            <NavPillButton
                                key={tab.id}
                                active={active}
                                aria-current={href && active ? 'page' : undefined}
                                aria-expanded={!href && handleMore ? active : undefined}
                                aria-haspopup={!href && handleMore ? 'dialog' : undefined}
                                aria-label={tab.ariaLabel ?? tab.label}
                                {...(href
                                    ? { component: Link, href }
                                    : { onClick: handleMore })}>
                                {tab.icon}
                                { active &&
                                    <Typography variant="caption">
                                        {tab.label}
                                    </Typography> }
                            </NavPillButton>
                        );
                    }) }
                </FloatingPill>
            </Stack>

            <MobileMoreSheet
                data={data}
                onClose={() => setMoreOpen(false)}
                onOpenHelp={() => setHelpOpen(true)}
                open={moreOpen}
                relativePathname={relativePathname} />

            { !!data.emergencyHref &&
                <EmergencyContactDialog
                    emergencyHref={data.emergencyHref}
                    onClose={() => setHelpOpen(false)}
                    open={helpOpen} /> }
        </>
    );
}

/**
 * Presentation attributes for each live shift status dot in mobile navigation.
 */
const kMobileShiftBadgeConfig: Record<NavigationShiftStatus, {
    animation: 'breathe' | 'none' | 'pulse';
    ariaLabel: string;
    severity: 'success' | 'warning';
}> = {
    active: {
        animation: 'breathe',
        ariaLabel: 'Your schedule (active shift)',
        severity: 'success',
    },
    imminent: {
        animation: 'pulse',
        ariaLabel: 'Your schedule (upcoming shift within 15 minutes)',
        severity: 'warning',
    },
    upcoming: {
        animation: 'none',
        ariaLabel: 'Your schedule (upcoming shift)',
        severity: 'warning',
    },
};

/**
 * Elevated M3 Expressive floating navigation pill container.
 */
const FloatingPill = styled(Paper)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.m3.floatingNav,
        borderRadius: kPillBorderRadius,
        display: 'inline-flex',
        gap: theme.spacing(0.5),
        padding: theme.spacing(0.75),
        pointerEvents: 'auto',
        ...floatingPillShadow(theme, 'nav'),
    };
}) as typeof Paper;

/**
 * Individual destination button inside the floating pill. Displays only an icon when inactive, and
 * expands into a `secondaryContainer` pill with its label when active.
 */
const NavPillButton = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'active',
})<{ active: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        color: palette.text.secondary,
        display: 'inline-flex',
        gap: theme.spacing(0.75),
        height: 40,
        justifyContent: 'center',
        minWidth: 44,
        paddingLeft: theme.spacing(1.25),
        paddingRight: theme.spacing(1.25),
        transition: theme.transitions.create([ 'background-color', 'color', 'padding' ], {
            duration: theme.transitions.duration.shorter,
        }),

        variants: [
            {
                props: { active: true },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                    paddingLeft: theme.spacing(2),
                    paddingRight: theme.spacing(2),
                },
            },
        ],
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<{ active: boolean }>>;
