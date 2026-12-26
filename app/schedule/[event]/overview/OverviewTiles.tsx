// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import type SvgIcon from '@mui/material/SvgIcon';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import BookIcon from '@mui/icons-material/Book';
import BookOutlinedIcon from '@mui/icons-material/BookOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import FeedbackOutlinedIcon from '@mui/icons-material/FeedbackOutlined';
import Grid from '@mui/material/Grid';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';

import type { TileAccentKey } from './OverviewTile';
import { OverviewTile } from './OverviewTile';
import { getSchedulePath } from '../lib/navigationTypes';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { type DismissibleOverviewActionTileId, dismissOverviewActionTile,
    restoreOverviewActionTile } from './OverviewActions';

/** Identifier of an actionable tile on the schedule overview page. */
export type OverviewTileId =
    'duty-book' | 'events' | 'feedback' | 'hotel' | 'knowledge' | 'scanner' | 'schedule' |
    'ticket';

interface OverviewTileMetadata {
    accent: TileAccentKey;
    activeIcon?: typeof SvgIcon;
    icon: typeof SvgIcon;
    label: string;
    segment: string;
}

const kOverviewTiles: Record<OverviewTileId, OverviewTileMetadata> = {
    'duty-book': { accent: 'tileAccentD', activeIcon: BookIcon, icon: BookOutlinedIcon,
        label: 'Duty book', segment: '/duty-book' },
    events: { accent: 'tileAccentB', icon: EventNoteOutlinedIcon, label: 'Events',
        segment: '/areas' },
    feedback: { accent: 'tileAccentE', icon: FeedbackOutlinedIcon, label: 'Feedback',
        segment: '/feedback' },
    hotel: { accent: 'secondary', icon: HotelOutlinedIcon, label: 'Hotel', segment: '/hotel' },
    knowledge: { accent: 'tileAccentA', icon: InfoOutlinedIcon, label: 'FAQ',
        segment: '/knowledge' },
    scanner: { accent: 'tileAccentC', icon: QrCodeScannerIcon, label: 'Scanner',
        segment: '/scanner' },
    schedule: { accent: 'tileAccentF', icon: AccessTimeIcon, label: 'Schedule',
        segment: '/schedule' },
    ticket: { accent: 'secondary', icon: ConfirmationNumberOutlinedIcon, label: 'Ticket',
        segment: '/ticket' },
};

function isDismissibleTile(tileId: OverviewTileId): tileId is DismissibleOverviewActionTileId {
    return tileId === 'hotel' || tileId === 'ticket';
}

interface OverviewTilesProps {
    compact?: boolean;
    dutyBookSubtitle?: string;
    dutyBookUnread?: number;
    eventSlug: string;
    tiles: OverviewTileId[];
}

/** Renders the Bento grid of CTA tiles on the schedule overview page. */
export function OverviewTiles(props: OverviewTilesProps) {
    const { compact, dutyBookSubtitle, dutyBookUnread, eventSlug, tiles } = props;
    const router = useRouter();
    const { dismissToast, showToast } = useScheduleToast();
    const [ dismissed, setDismissed ] = useState<Set<DismissibleOverviewActionTileId>>(
        () => new Set());
    const [ , startTransition ] = useTransition();
    const inFlightRef = useRef<Set<DismissibleOverviewActionTileId>>(new Set());

    const visibleTiles = tiles.filter(
        tileId => !dismissed.has(tileId as DismissibleOverviewActionTileId));
    if (!visibleTiles.length)
        return null;

    function updateDismissed(tileId: DismissibleOverviewActionTileId, hidden: boolean) {
        setDismissed(current => {
            const next = new Set(current);
            if (hidden)
                next.add(tileId);
            else
                next.delete(tileId);
            return next;
        });
    }

    function mutateTile(tileId: DismissibleOverviewActionTileId, hidden: boolean) {
        if (inFlightRef.current.has(tileId))
            return;

        const toastKey = `overview-tile-${tileId}`;
        inFlightRef.current.add(tileId);
        updateDismissed(tileId, hidden);
        if (hidden) {
            showToast({
                action: { label: 'Undo', onClick: () => mutateTile(tileId, /* hidden= */ false) },
                durationMs: 6000,
                key: toastKey,
                message: `${kOverviewTiles[tileId].label} tile hidden · ` +
                    'Still in your account menu',
            });
        }

        const revert = () => {
            updateDismissed(tileId, !hidden);
            if (hidden)
                dismissToast(toastKey);
        };

        startTransition(async () => {
            try {
                const response = hidden
                    ? await dismissOverviewActionTile(tileId)
                    : await restoreOverviewActionTile(tileId);
                if (response.success)
                    router.refresh();
                else
                    revert();
            } catch {
                revert();
            } finally {
                inFlightRef.current.delete(tileId);
            }
        });
    }

    const gridSize = visibleTiles.length > 3 ? { xs: 6, sm: 'grow' as const } : 'grow';

    return (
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
                            icon={isDutyBookActive && tile.activeIcon ? tile.activeIcon : tile.icon}
                            label={tile.label}
                            layout={compact ? 'compact' : 'action'}
                            onDismiss={isDismissibleTile(tileId)
                                ? () => mutateTile(tileId, /* hidden= */ true)
                                : undefined}
                            subtitle={isDutyBookActive ? dutyBookSubtitle : undefined} />
                    </Grid>
                );
            }) }
        </Grid>
    );
}
