// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import CloseIcon from '@mui/icons-material/Close';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ProgrammeDay, ProgrammeTimeBlockId } from './programmeData';
import { Badge } from '../components/Badge';
import { SegmentedControl } from '../components/SegmentedControl';
import { mixColor } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

import { kPillBorderRadius } from '../Constants';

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

/**
 * Mobile Material Design 3 bottom sheet for selecting the active programme day, time block (or
 * `Now`), and whether ongoing & all-day spaces are included in the chronological list.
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

    return (
        <Drawer
            anchor="bottom"
            onClose={onClose}
            open={open}
            slotProps={{ paper: { sx: { maxWidth: 560, mx: 'auto' } } }}>
            <Box sx={{
                pb: 'max(16px, env(safe-area-inset-bottom, 0px))',
                pt: 1.25,
                px: 2,
            }}>
                <Box sx={{
                    bgcolor: 'divider',
                    borderRadius: kPillBorderRadius,
                    height: 4,
                    mb: 1.5,
                    mx: 'auto',
                    width: 36,
                }} />

                <Stack spacing={1.5} useFlexGap>
                    <Stack
                        direction="row"
                        sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography variant="subtitle1">
                            Filter programme
                        </Typography>
                        <IconButton aria-label="Close" onClick={onClose} size="small">
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Stack>

                    { !!activeDay.now &&
                        <BlockOptionButton
                            onClick={() => onSelectBlock('now')}
                            selected={isNowSelected}>
                            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                                <Badge
                                    animation="pulse"
                                    severity="primary"
                                    surface={isNowSelected ? 'secondary' : 'card'}
                                    variant="dot" />
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                    Now
                                </Typography>
                            </Stack>
                            <Badge
                                aria-label={pluralize(activeDay.now.count, 'event')}
                                count={activeDay.now.count}
                                severity="primary"
                                surface={isNowSelected ? 'secondary' : 'card'} />
                        </BlockOptionButton> }

                    { dayOptions.length > 1 &&
                        <SegmentedControl
                            aria-label="Programme day"
                            onChange={onSelectDay}
                            options={dayOptions}
                            value={activeDay.dateKey} /> }

                    <Box sx={{
                        display: 'grid',
                        gap: 1,
                        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    }}>
                        { activeDay.blocks.map(block => {
                            const selected = !isNowSelected && block.id === activeBlockId;
                            return (
                                <BlockOptionButton
                                    key={block.id}
                                    onClick={() => onSelectBlock(block.id)}
                                    selected={selected}>
                                    <Typography noWrap variant="body2" sx={{ fontWeight: 600 }}>
                                        {block.label}
                                    </Typography>
                                    <Badge
                                        aria-label={pluralize(block.count, 'event')}
                                        count={block.count}
                                        severity={selected ? 'primary' : 'secondary'}
                                        surface={selected ? 'secondary' : 'card'} />
                                </BlockOptionButton>
                            );
                        }) }
                    </Box>

                    { ongoingCount > 0 &&
                        <SwitchRow component="label">
                            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                    Include ongoing &amp; all-day spaces
                                </Typography>
                                <Typography color="textSecondary" variant="caption">
                                    {`${pluralize(ongoingCount, 'space')} · shown in the list`}
                                </Typography>
                            </Box>
                            <Switch
                                checked={allDay}
                                onChange={(_, checked) => onToggleAllDay(checked)} />
                        </SwitchRow> }

                    <Button color="primary" fullWidth onClick={onClose} variant="contained">
                        {`Show ${pluralize(visibleCount, 'event')}`}
                    </Button>
                </Stack>
            </Box>
        </Drawer>
    );
}

const BlockOptionButton = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'selected',
})<{ selected: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.secondary.main, 22, palette.background.paper),
        borderRadius: kPillBorderRadius,
        color: palette.text.primary,
        display: 'flex',
        gap: theme.spacing(1),
        justifyContent: 'space-between',
        minHeight: 40,
        minWidth: 0,
        padding: theme.spacing(0, 1.75),
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',
        '&:hover': {
            backgroundColor: mixColor(palette.secondary.main, 34, palette.background.paper),
        },
        variants: [
            {
                props: { selected: true },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                    '&:hover': {
                        backgroundColor:
                            mixColor(palette.secondary.main, 88, palette.secondary.contrastText),
                    },
                },
            },
        ],
    };
});

const SwitchRow = styled(Box)(({ theme }) => ({
    alignItems: 'center',
    backgroundColor: (theme.vars || theme).palette.background.paper,
    borderRadius: theme.shape.borderRadius,
    cursor: 'pointer',
    display: 'flex',
    gap: theme.spacing(1.5),
    justifyContent: 'space-between',
    padding: theme.spacing(1.25, 1.75),
})) as typeof Box;
