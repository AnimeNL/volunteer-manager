// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useState } from 'react';
import { usePathname } from 'next/navigation';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import AppsIcon from '@mui/icons-material/Apps';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import EventNoteIcon from '@mui/icons-material/EventNote';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import HomeIcon from '@mui/icons-material/Home';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import List from '@mui/material/List';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { MobileNavigationTab, NavigationShiftStatus,
    SecondaryNavigationData } from '../lib/navigationTypes';
import { Badge } from '../components/Badge';
import { EmergencyContactDialog } from '../components/EventBannerChrome';
import { NavigationUtilityRow } from './NavigationUtilityRow';
import { SecondaryNavigationItems, kShiftStatusStyles } from './NavigationItem';
import { floatingPillShadow, omitProps } from '../lib/scheduleStyles';
import { getActiveMobileTab, getRelativeNavigationPath,
    getSchedulePath } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';

import { kPillBorderRadius } from '../Constants';

const kMobileShiftAriaLabels: Record<NavigationShiftStatus, string> = {
    active: 'Your schedule (active shift)',
    imminent: 'Your schedule (upcoming shift within 15 minutes)',
    upcoming: 'Your schedule (upcoming shift)',
};

/**
 * Route-aware mobile floating pill bar hidden when `data` is unavailable (e.g. 401/403/404
 * pages), rendering active-only labels and the More bottom drawer.
 */
export function MobileNavigationBar(props: { data?: SecondaryNavigationData }) {
    if (!props.data)
        return null;
    return <MobileNavigationBarContent data={props.data} />;
}

function MobileNavigationBarContent(props: { data: SecondaryNavigationData }) {
    const { data } = props;
    const pathname = usePathname();

    const [ helpOpen, setHelpOpen ] = useState<boolean>(false);
    const [ moreOpen, setMoreOpen ] = useState<boolean>(false);

    const slug = data.eventSlug;
    const relativePathname = getRelativeNavigationPath(pathname, slug);
    const displayTab = moreOpen ? 'more' : getActiveMobileTab(relativePathname);
    const pendingHelpRequests = data.pendingHelpRequests ?? 0;
    const unreadDutyBook = data.unreadDutyBook ?? 0;
    const shiftStatus = data.shiftStatus;
    const shiftStyle = shiftStatus ? kShiftStatusStyles[shiftStatus] : undefined;
    const hasUtilityRow = data.hasMap || !!data.emergencyHref;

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

    const moreSurface = displayTab === 'more' ? 'secondary' : 'floatingNav';
    const moreBadge = pendingHelpRequests > 0 ? (
        <Badge animation="pulse" count={pendingHelpRequests} max={9} severity="error"
               surface={moreSurface}>
            <AppsIcon fontSize="small" />
        </Badge>
    ) : unreadDutyBook > 0 ? (
        <Badge count={unreadDutyBook} max={9}
               severity={displayTab === 'more' ? 'primary' : 'secondary'} surface={moreSurface}>
            <AppsIcon fontSize="small" />
        </Badge>
    ) : <AppsIcon fontSize="small" />;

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
            ariaLabel: shiftStatus ? kMobileShiftAriaLabels[shiftStatus] : 'Your schedule',
            segment: '/schedule',
            icon: (
                <Badge
                    animation={shiftStyle?.animation ?? 'none'}
                    severity={shiftStyle?.severity ?? 'warning'}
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
        { id: 'more', label: 'More', ariaLabel: moreAriaLabel, icon: moreBadge },
    ];

    const closeMore = () => setMoreOpen(false);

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
                <FloatingPill aria-label="Primary navigation" component="nav" elevation={0}>
                    { tabs.map(tab => {
                        const active = displayTab === tab.id;
                        const href = tab.segment !== undefined
                            ? getSchedulePath(slug, tab.segment)
                            : undefined;

                        return (
                            <NavPillButton
                                key={tab.id}
                                active={active}
                                aria-current={href && active ? 'page' : undefined}
                                aria-expanded={!href ? active : undefined}
                                aria-haspopup={!href ? 'dialog' : undefined}
                                aria-label={tab.ariaLabel ?? tab.label}
                                {...(href
                                    ? { component: Link, href }
                                    : { onClick: () => setMoreOpen(true) })}>
                                {tab.icon}
                                { active && <Typography variant="caption">{tab.label}</Typography> }
                            </NavPillButton>
                        );
                    }) }
                </FloatingPill>
            </Stack>

            <Drawer anchor="bottom" onClose={closeMore} open={moreOpen}>
                <Box sx={{ p: 1.5, pb: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
                    <Box aria-hidden="true" sx={{
                        bgcolor: 'divider',
                        borderRadius: `${kPillBorderRadius}px`,
                        height: 4,
                        mb: 1,
                        mx: 'auto',
                        width: 36,
                    }} />
                    { hasUtilityRow &&
                        <>
                            <NavigationUtilityRow
                                emergencyHref={data.emergencyHref}
                                eventSlug={slug}
                                hasMap={data.hasMap}
                                onHelpAction={() => { closeMore(); setHelpOpen(true); }}
                                onNavigate={closeMore}
                                relativePathname={relativePathname}
                                variant="sheet" />
                            <Divider sx={{ my: 1 }} />
                        </> }
                    <List disablePadding>
                        <SecondaryNavigationItems
                            data={data}
                            onNavigate={closeMore}
                            relativePathname={relativePathname}
                            sheet />
                    </List>
                </Box>
            </Drawer>

            { !!data.emergencyHref &&
                <EmergencyContactDialog
                    emergencyHref={data.emergencyHref}
                    onClose={() => setHelpOpen(false)}
                    open={helpOpen} /> }
        </>
    );
}

const FloatingPill = styled(Paper)(({ theme }) => ({
    alignItems: 'center',
    backgroundColor: (theme.vars || theme).palette.m3.floatingNav,
    borderRadius: kPillBorderRadius,
    display: 'inline-flex',
    gap: theme.spacing(0.5),
    padding: theme.spacing(0.75),
    pointerEvents: 'auto',
    ...floatingPillShadow(theme, 'nav'),
})) as typeof Paper;

const NavPillButton = styled(ButtonBase, {
    shouldForwardProp: omitProps('active'),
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
        paddingInline: theme.spacing(1.25),
        transition: theme.transitions.create([ 'background-color', 'color', 'padding' ], {
            duration: theme.transitions.duration.shorter,
        }),
        variants: [
            {
                props: { active: true },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                    paddingInline: theme.spacing(2),
                },
            },
        ],
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<{ active: boolean }>>;
