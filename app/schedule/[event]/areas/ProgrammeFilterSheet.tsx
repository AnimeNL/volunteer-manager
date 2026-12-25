// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import Switch from '@mui/material/Switch';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ProgrammeDay, ProgrammeTimeBlockId } from './programmeData';
import { Badge } from '../components/Badge';
import { IconBadge } from '../components/IconBadge';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { SegmentedControl } from '../components/SegmentedControl';
import { SelectableTile } from '../components/SelectableTile';
import { pluralize } from '../lib/format';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

/**
 * Props accepted by `<ProgrammeFilterSheet>`.
 */
interface ProgrammeFilterSheetProps {
    activeBlockId?: ProgrammeTimeBlockId;
    activeDay: ProgrammeDay;
    allDay: boolean;
    days: readonly ProgrammeDay[];
    isNowSelected: boolean;
    onClose: () => void;
    onSelectBlock: (blockId: ProgrammeTimeBlockId | 'now') => void;
    onSelectDay: (dateKey: string) => void;
    onToggleAllDay: (enabled: boolean) => void;
    ongoingCount: number;
    open: boolean;
    visibleCount: number;
}

interface FilterTileEntry {
    count: number;
    id: ProgrammeTimeBlockId | 'now';
    isNow: boolean;
    label: string;
    subtitle: string;
}

const kBlockHours: Record<ProgrammeTimeBlockId, string> = {
    morning: '04:00–13:00',
    afternoon: '13:00–17:00',
    evening: '17:00–21:00',
    'late-night': '21:00–04:00',
};

/**
 * Responsive filter sheet (`<ResponsiveDialog>`: full-width bottom sheet below `md`, centred
 * dialog from `md` to `lg`) for selecting the active programme day, time block (or `Now`), and
 * whether ongoing & all-day spaces are included in the chronological list.
 */
export function ProgrammeFilterSheet(props: ProgrammeFilterSheetProps) {
    const {
        activeBlockId,
        activeDay,
        allDay,
        days,
        isNowSelected,
        onClose,
        onSelectBlock,
        onSelectDay,
        onToggleAllDay,
        ongoingCount,
        open,
        visibleCount,
    } = props;

    const dayOptions = days.map(day => ({ label: day.fullLabel, value: day.dateKey }));
    const tiles: FilterTileEntry[] = [
        ...(activeDay.now ? [ {
            count: activeDay.now.count,
            id: 'now' as const,
            isNow: true,
            label: 'Now',
            subtitle: 'Live & soon',
        } ] : []),
        ...activeDay.blocks.map(block => ({
            count: block.count,
            id: block.id,
            isNow: false,
            label: block.label,
            subtitle: kBlockHours[block.id],
        })),
    ];

    const columns = tiles.length === 1 ? 1 : (tiles.length === 3 ? 3 : 2);

    return (
        <ResponsiveDialog
            closeLabel={`Show ${pluralize(visibleCount, 'event')}`}
            closeVariant="contained"
            icon={
                <IconBadge size="sm">
                    <TuneOutlinedIcon fontSize="small" />
                </IconBadge>
            }
            maxWidth="xs"
            onClose={onClose}
            open={open}
            title="Filter programme">
            <Stack spacing={1.5} useFlexGap>
                { dayOptions.length > 1 &&
                    <SegmentedControl
                        aria-label="Programme day"
                        onChange={onSelectDay}
                        options={dayOptions}
                        value={activeDay.dateKey} /> }

                <Box sx={{
                    display: 'grid',
                    gap: 1.5,
                    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                }}>
                    { tiles.map(tile => {
                        const selected = tile.isNow
                            ? isNowSelected
                            : (!isNowSelected && tile.id === activeBlockId);

                        return (
                            <SelectableTile
                                key={tile.id}
                                onClick={() => onSelectBlock(tile.id)}
                                selected={selected}>
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        minWidth: 0,
                                        width: '100%',
                                    }}>
                                    <Stack
                                        direction="row"
                                        spacing={0.75}
                                        sx={{ alignItems: 'center', minWidth: 0 }}>
                                        { tile.isNow &&
                                            <Badge
                                                animation="pulse"
                                                severity="primary"
                                                surface={selected ? 'secondary' : 'card'}
                                                variant="dot" /> }
                                        <Typography noWrap sx={{ fontWeight: 600 }} variant="body2">
                                            {tile.label}
                                        </Typography>
                                    </Stack>
                                    <Badge
                                        aria-label={pluralize(tile.count, 'event')}
                                        count={tile.count}
                                        severity={tile.isNow || selected ? 'primary' : 'secondary'}
                                        surface={selected ? 'secondary' : 'card'} />
                                </Stack>
                                <Typography
                                    color={selected ? 'inherit' : 'textSecondary'}
                                    noWrap
                                    sx={selected ? { opacity: 0.85 } : undefined}
                                    variant="caption">
                                    {tile.subtitle}
                                </Typography>
                            </SelectableTile>
                        );
                    }) }
                </Box>

                { ongoingCount > 0 &&
                    <SwitchRow component="label">
                        <Stack
                            direction="row"
                            spacing={1.25}
                            sx={{ alignItems: 'center', flex: '1 1 auto', minWidth: 0 }}>
                            <IconBadge size="sm">
                                <StorefrontOutlinedIcon fontSize="small" />
                            </IconBadge>
                            <Stack spacing={0.5} sx={{ minWidth: 0 }}>
                                <Typography noWrap sx={{ fontWeight: 600 }} variant="body2">
                                    Include all-day events
                                </Typography>
                                <Typography color="textSecondary" noWrap variant="caption">
                                    {`${pluralize(ongoingCount, 'event')} · shown in the list`}
                                </Typography>
                            </Stack>
                        </Stack>
                        <Switch
                            checked={allDay}
                            onChange={(_, checked) => onToggleAllDay(checked)} />
                    </SwitchRow> }
            </Stack>
        </ResponsiveDialog>
    );
}

const SwitchRow = styled(Box)(({ theme }) => ({
    alignItems: 'center',
    backgroundColor: (theme.vars || theme).palette.m3.sheet,
    borderRadius: kIconBadgeSmBorderRadiusPx,
    cursor: 'pointer',
    display: 'flex',
    gap: theme.spacing(1.5),
    justifyContent: 'space-between',
    padding: theme.spacing(1.125, 1.5),
})) as typeof Box;
