// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';

import type SvgIcon from '@mui/material/SvgIcon';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import BookIcon from '@mui/icons-material/Book';
import BookOutlinedIcon from '@mui/icons-material/BookOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import FeedbackOutlinedIcon from '@mui/icons-material/FeedbackOutlined';
import Grid from '@mui/material/Grid';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';

import type { TileAccentKey } from './OverviewTile';
import { OverviewTile } from './OverviewTile';
import { getSchedulePath } from '../lib/navigationTypes';

import type { DismissibleOverviewActionTileId } from './OverviewActions';
import { kDismissibleOverviewTileSettings } from '../Constants';

import { dismissOverviewActionTile } from './OverviewActions';

/**
 * Identifier of an actionable tile on the schedule overview page.
 */
export type OverviewTileId =
    DismissibleOverviewActionTileId | 'duty-book' | 'feedback' | 'knowledge' | 'scanner'
    | 'schedule';

/**
 * Static metadata describing each actionable overview tile.
 */
interface OverviewTileMetadata {
    accent?: TileAccentKey;
    activeIcon?: typeof SvgIcon;
    icon: typeof SvgIcon;
    label: string;
    segment: string;
    subtitle?: string;
}

/**
 * Returns whether the given `tileId` can be dismissed by the volunteer.
 */
function isDismissibleTile(tileId: OverviewTileId): tileId is DismissibleOverviewActionTileId {
    return tileId in kDismissibleOverviewTileSettings;
}

/**
 * Registry of overview tile definitions indexed by tile ID. Each tile keeps a stable colour
 * identity (`accent` omitted for primary, or an analogous tone) regardless of layout slot.
 */
const kOverviewTiles: Record<OverviewTileId, OverviewTileMetadata> = {
    'duty-book': {
        accent: 'tileAccentD',
        activeIcon: BookIcon,
        icon: BookOutlinedIcon,
        label: 'Duty book',
        segment: '/duty-book',
    },
    feedback: {
        accent: 'tileAccentE',
        icon: FeedbackOutlinedIcon,
        label: 'Feedback',
        segment: '/feedback',
    },
    hotel: {
        accent: 'tileAccentB',
        icon: HotelOutlinedIcon,
        label: 'Hotel',
        segment: '/hotel',
    },
    knowledge: {
        accent: 'tileAccentA',
        icon: InfoOutlinedIcon,
        label: 'FAQ',
        segment: '/knowledge',
    },
    scanner: {
        accent: 'tileAccentC',
        icon: QrCodeScannerIcon,
        label: 'Scanner',
        segment: '/scanner',
    },
    schedule: {
        accent: 'tileAccentF',
        icon: AccessTimeIcon,
        label: 'Schedule',
        segment: '/schedule',
    },
    ticket: {
        icon: ConfirmationNumberOutlinedIcon,
        label: 'Your ticket',
        segment: '/ticket',
        subtitle: 'Welcoming you to the festival',
    },
};

/**
 * Props accepted by the `<OverviewTiles>` component.
 */
interface OverviewTilesProps {
    /**
     * Renders supporting tiles in a compact horizontal layout for secondary resource rows.
     */
    compact?: boolean;

    /**
     * Optional recency subtitle shown on the Duty book tile when unread entries exist.
     */
    dutyBookSubtitle?: string;

    /**
     * Number of unread Duty book entries for the volunteer; values above 0 activate the tile badge.
     */
    dutyBookUnread?: number;

    /**
     * Slug of the active event used to build schedule destination URLs.
     */
    eventSlug: string;

    /**
     * Ordered list of eligible, non-dismissed action tile IDs to display.
     */
    tiles: OverviewTileId[];
}

/**
 * Renders the Bento grid of CTA tiles on the schedule overview page. When visible, the `ticket`
 * tile occupies the horizontal hero slot while all other tiles render in the supporting grid.
 */
export function OverviewTiles(props: OverviewTilesProps) {
    const { eventSlug } = props;
    const router = useRouter();
    const [ dismissed, setDismissed ] = useState<ReadonlySet<OverviewTileId>>(() => new Set());
    const [ , startTransition ] = useTransition();
    const inFlightRef = useRef<Set<OverviewTileId>>(new Set());

    function restoreTile(tileId: DismissibleOverviewActionTileId) {
        setDismissed(current => {
            const next = new Set(current);
            next.delete(tileId);
            return next;
        });
    }

    function handleDismiss(tileId: DismissibleOverviewActionTileId) {
        if (inFlightRef.current.has(tileId))
            return;

        inFlightRef.current.add(tileId);
        setDismissed(current => new Set([ ...current, tileId ]));

        startTransition(async () => {
            try {
                const response = await dismissOverviewActionTile(tileId);
                if (response.success)
                    router.refresh();
                else
                    restoreTile(tileId);
            } catch {
                restoreTile(tileId);
            } finally {
                inFlightRef.current.delete(tileId);
            }
        });
    }

    let showTicket = false;
    const supportingIds: OverviewTileId[] = [];
    for (const id of props.tiles) {
        if (dismissed.has(id))
            continue;
        if (id === 'ticket')
            showTicket = true;
        else
            supportingIds.push(id);
    }

    if (!showTicket && !supportingIds.length)
        return null;

    const supportingGridSize = supportingIds.length > 3 ? { xs: 6, sm: 'grow' as const } : 'grow';

    function getTileProps(tileId: OverviewTileId) {
        const tile = kOverviewTiles[tileId];
        const isDutyBookActive =
            tileId === 'duty-book' && !!props.dutyBookUnread && props.dutyBookUnread > 0;

        return {
            accent: tile.accent,
            badge: isDutyBookActive ? props.dutyBookUnread : undefined,
            href: getSchedulePath(eventSlug, tile.segment),
            icon: isDutyBookActive && tile.activeIcon ? tile.activeIcon : tile.icon,
            label: tile.label,
            onDismiss: isDismissibleTile(tileId) ? () => handleDismiss(tileId) : undefined,
            subtitle: isDutyBookActive ? props.dutyBookSubtitle : tile.subtitle,
        };
    }

    return (
        <Grid container spacing={1.25}>
            { showTicket &&
                <Grid size={{ xs: 12, md: supportingIds.length > 0 ? 5 : 12 }}>
                    <OverviewTile {...getTileProps('ticket')} layout="hero" />
                </Grid> }

            { supportingIds.length > 0 &&
                <Grid container spacing={1.25} size={showTicket ? { xs: 12, md: 7 } : 12}>
                    { supportingIds.map(tileId => (
                        <Grid key={tileId} size={supportingGridSize}>
                            <OverviewTile
                                {...getTileProps(tileId)}
                                layout={props.compact ? 'compact' : 'action'} />
                        </Grid>
                    )) }
                </Grid> }
        </Grid>
    );
}
