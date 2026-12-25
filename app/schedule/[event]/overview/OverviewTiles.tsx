// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import type SvgIcon from '@mui/material/SvgIcon';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import BookIcon from '@mui/icons-material/Book';
import BookOutlinedIcon from '@mui/icons-material/BookOutlined';
import Button from '@mui/material/Button';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import FeedbackOutlinedIcon from '@mui/icons-material/FeedbackOutlined';
import Grid from '@mui/material/Grid';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import Portal from '@mui/material/Portal';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import Snackbar from '@mui/material/Snackbar';

import type { TileAccentKey } from './OverviewTile';
import { OverviewTile } from './OverviewTile';
import { getSchedulePath } from '../lib/navigationTypes';

import { type DismissibleOverviewActionTileId, dismissOverviewActionTile,
    restoreOverviewActionTile } from './OverviewActions';

/**
 * Identifier of an actionable tile on the schedule overview page.
 */
export type OverviewTileId =
    'duty-book' | 'events' | 'feedback' | 'hotel' | 'knowledge' | 'scanner' | 'schedule' |
    'ticket';

/**
 * Static metadata describing each actionable overview tile.
 */
interface OverviewTileMetadata {
    accent: TileAccentKey;
    activeIcon?: typeof SvgIcon;
    icon: typeof SvgIcon;
    label: string;
    segment: string;
}

/**
 * Registry of overview tile definitions indexed by tile ID. Each tile keeps a stable analogous
 * colour identity regardless of layout slot.
 */
const kOverviewTiles: Record<OverviewTileId, OverviewTileMetadata> = {
    'duty-book': {
        accent: 'tileAccentD',
        activeIcon: BookIcon,
        icon: BookOutlinedIcon,
        label: 'Duty book',
        segment: '/duty-book',
    },
    events: {
        accent: 'tileAccentB',
        icon: EventNoteOutlinedIcon,
        label: 'Events',
        segment: '/areas',
    },
    feedback: {
        accent: 'tileAccentE',
        icon: FeedbackOutlinedIcon,
        label: 'Feedback',
        segment: '/feedback',
    },
    hotel: {
        accent: 'secondary',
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
        accent: 'secondary',
        icon: ConfirmationNumberOutlinedIcon,
        label: 'Ticket',
        segment: '/ticket',
    },
};

/**
 * Returns whether the given `tileId` can be dismissed by the volunteer.
 */
function isDismissibleTile(tileId: OverviewTileId): tileId is DismissibleOverviewActionTileId {
    return tileId === 'hotel' || tileId === 'ticket';
}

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
     * Ordered list of action tile IDs to display.
     */
    tiles: OverviewTileId[];
}

/**
 * Renders the Bento grid of CTA tiles on the schedule overview page.
 */
export function OverviewTiles(props: OverviewTilesProps) {
    const { compact, dutyBookSubtitle, dutyBookUnread, eventSlug, tiles } = props;
    const router = useRouter();
    const [ dismissed, setDismissed ] = useState<Set<DismissibleOverviewActionTileId>>(
        () => new Set());
    const [ snackbarTile, setSnackbarTile ] = useState<
        DismissibleOverviewActionTileId | undefined
    >();
    const [ , startTransition ] = useTransition();
    const inFlightRef = useRef<Set<DismissibleOverviewActionTileId>>(new Set());

    const visibleTiles = tiles.filter(
        tileId => !dismissed.has(tileId as DismissibleOverviewActionTileId));
    if (!visibleTiles.length && !snackbarTile)
        return null;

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
        setDismissed(current => new Set(current).add(tileId));
        setSnackbarTile(tileId);

        startTransition(async () => {
            try {
                const response = await dismissOverviewActionTile(tileId);
                if (response.success) {
                    router.refresh();
                } else {
                    restoreTile(tileId);
                    setSnackbarTile(current => current === tileId ? undefined : current);
                }
            } catch {
                restoreTile(tileId);
                setSnackbarTile(current => current === tileId ? undefined : current);
            } finally {
                inFlightRef.current.delete(tileId);
            }
        });
    }

    function handleUndo(tileId: DismissibleOverviewActionTileId) {
        if (inFlightRef.current.has(tileId))
            return;

        inFlightRef.current.add(tileId);
        restoreTile(tileId);
        setSnackbarTile(undefined);

        startTransition(async () => {
            try {
                const response = await restoreOverviewActionTile(tileId);
                if (response.success)
                    router.refresh();
                else
                    setDismissed(current => new Set(current).add(tileId));
            } catch {
                setDismissed(current => new Set(current).add(tileId));
            } finally {
                inFlightRef.current.delete(tileId);
            }
        });
    }

    const gridSize = visibleTiles.length > 3 ? { xs: 6, sm: 'grow' as const } : 'grow';

    return (
        <>
            { visibleTiles.length > 0 &&
                <Grid container spacing={1.25}>
                    { visibleTiles.map(tileId => {
                        const tile = kOverviewTiles[tileId];
                        const isDutyBookActive =
                            tileId === 'duty-book' && !!dutyBookUnread && dutyBookUnread > 0;

                        return (
                            <Grid key={tileId} size={gridSize}>
                                <OverviewTile
                                    accent={tile.accent}
                                    badge={isDutyBookActive ? dutyBookUnread : undefined}
                                    href={getSchedulePath(eventSlug, tile.segment)}
                                    icon={
                                        isDutyBookActive && tile.activeIcon
                                            ? tile.activeIcon
                                            : tile.icon
                                    }
                                    label={tile.label}
                                    layout={compact ? 'compact' : 'action'}
                                    onDismiss={
                                        isDismissibleTile(tileId)
                                            ? () => handleDismiss(tileId)
                                            : undefined
                                    }
                                    subtitle={isDutyBookActive ? dutyBookSubtitle : undefined} />
                            </Grid>
                        );
                    }) }
                </Grid> }
            <Portal>
                <Snackbar
                    action={
                        snackbarTile
                            ? (
                                <Button
                                    color="inherit"
                                    onClick={() => handleUndo(snackbarTile)}
                                    size="small">
                                    Undo
                                </Button>
                            )
                            : undefined
                    }
                    autoHideDuration={6000}
                    message={
                        snackbarTile
                            ? `${kOverviewTiles[snackbarTile].label} tile hidden · ` +
                                'Still in your account menu'
                            : undefined
                    }
                    onClose={() => setSnackbarTile(undefined)}
                    open={!!snackbarTile} />
            </Portal>
        </>
    );
}
