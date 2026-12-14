// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useMemo, useState } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CheckIcon from '@mui/icons-material/Check';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import CloseIcon from '@mui/icons-material/Close';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import SearchIcon from '@mui/icons-material/Search';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

import type { GetScheduleResult } from './ScheduleActions';

/**
 * Shared height (in px) for the filter input and toggle button group so they align cleanly.
 */
const kControlHeight = 36;

/**
 * Filter modes supported by the <ScheduleHighlightDialog>.
 */
type FilterMode = 'all' | 'attention' | 'selected';

/**
 * Shift metadata entry from the schedule result.
 */
type ScheduleShiftMetadata = GetScheduleResult['metadata']['shifts'][number];

/**
 * Formats the given number of `minutes` to an H or H:MM string.
 */
function formatMinutes(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes - hours * 60;

    return remainingMinutes ? `${hours}:${(`00` + remainingMinutes).slice(-2)}`
                            : `${hours}`;
}

/**
 * Formats scheduled vs. requested coverage for a single shift row.
 */
function formatCoverage(shift: ScheduleShiftMetadata): string {
    if (!shift.demandInMinutes)
        return shift.scheduledInMinutes ? `${formatMinutes(shift.scheduledInMinutes)}h` : '—';

    if (shift.status === 'complete')
        return `${formatMinutes(shift.scheduledInMinutes)}h`;

    const scheduled = formatMinutes(shift.scheduledInMinutes);
    const demand = formatMinutes(shift.demandInMinutes);
    return `${scheduled} / ${demand}h`;
}

/**
 * Returns the MUI theme palette color path for a shift's status.
 */
function getStatusColor(status: ScheduleShiftMetadata['status']): string {
    switch (status) {
        case 'error':
            return 'error.main';
        case 'warning':
            return 'warning.main';
        case 'complete':
        default:
            return 'text.secondary';
    }
}

/**
 * Props accepted by the <ScheduleHighlightDialog> component.
 */
interface ScheduleHighlightDialogProps {
    /**
     * Comma-separated string of the shifts that have been highlighted, if any.
     */
    highlighted?: string;

    /**
     * Whether shifts from other teams should be displayed in the dialog.
     */
    inclusiveShifts?: boolean;

    /**
     * The full set of shifts that should be displayed in the dialog.
     */
    shifts: GetScheduleResult['metadata']['shifts'];

    /**
     * The full set of teams for which shifts are known in the system.
     */
    teams: GetScheduleResult['metadata']['teams'];

    /**
     * Callback that should be invoked when the set of highlighted shifts changes.
     */
    onChange?: (shiftIds: number[]) => Promise<void>;

    /**
     * Callback that should be invoked when the dialog is requested to be closed.
     */
    onClose?: () => void;
}

/**
 * The <ScheduleHighlightDialog> component displays a compact, searchable table of shifts that can
 * be highlighted on the schedule, with inline coverage metrics to surface shifts needing work.
 */
export function ScheduleHighlightDialog(props: ScheduleHighlightDialogProps) {
    const { onChange } = props;

    // ---------------------------------------------------------------------------------------------

    const highlightedSet = useMemo(() => {
        if (!props.highlighted)
            return new Set<number>();

        return new Set(
            props.highlighted
                .split(',')
                .map(v => parseInt(v, 10))
                .filter(Number.isFinite));

    }, [ props.highlighted ]);

    // ---------------------------------------------------------------------------------------------

    const [ search, setSearch ] = useState<string>('');
    const [ filter, setFilter ] = useState<FilterMode>('all');
    const [ isClearing, setIsClearing ] = useState<boolean>(false);
    const [ isUpdating, setIsUpdating ] = useState<boolean>(false);

    const scopedShifts = useMemo(() => {
        return props.shifts.filter(shift => shift.localTeam || props.inclusiveShifts);
    }, [ props.inclusiveShifts, props.shifts ]);

    const counts = useMemo(() => {
        let attention = 0;
        let selected = 0;

        for (const shift of scopedShifts) {
            if (shift.status !== 'complete')
                attention++;
            if (highlightedSet.has(shift.id))
                selected++;
        }

        return { all: scopedShifts.length, attention, selected };
    }, [ highlightedSet, scopedShifts ]);

    const visibleShifts = useMemo(() => {
        const query = search.trim().toLowerCase();

        return scopedShifts.filter(shift => {
            if (filter === 'attention' && shift.status === 'complete')
                return false;
            if (filter === 'selected' && !highlightedSet.has(shift.id))
                return false;

            if (!query)
                return true;

            if (shift.label.toLowerCase().includes(query))
                return true;

            if (props.inclusiveShifts) {
                const teamLabel = props.teams[shift.team]?.label ?? '';
                return teamLabel.toLowerCase().includes(query);
            }

            return false;
        });
    }, [ filter, highlightedSet, props.inclusiveShifts, props.teams, scopedShifts, search ]);

    // ---------------------------------------------------------------------------------------------

    const handleClear = useCallback(async () => {
        setIsClearing(true);
        try {
            if (!!onChange)
                await onChange([]);

        } catch (error: any) {
            console.error(`Unable to clear the highlighted shifts: ${error}`);
        } finally {
            setIsClearing(false);
        }
    }, [ onChange ]);

    const handleToggle = useCallback(async (shiftId: number) => {
        setIsUpdating(true);
        try {
            if (!!onChange) {
                const next = new Set(highlightedSet);
                if (next.has(shiftId))
                    next.delete(shiftId);
                else
                    next.add(shiftId);

                await onChange([ ...next ]);
            }
        } catch (error: any) {
            console.error(`Unable to change the highlighted shifts: ${error}`);
        } finally {
            setIsUpdating(false);
        }
    }, [ highlightedSet, onChange ]);

    const handleFilterChange = useCallback((_event: unknown, nextFilter: FilterMode | null) => {
        if (nextFilter !== null)
            setFilter(nextFilter);
    }, []);

    // ---------------------------------------------------------------------------------------------

    const headerCellSx = {
        py: 0.75,
        fontSize: '0.7rem',
        fontWeight: 600,
        letterSpacing: '0.05em',
        textTransform: 'uppercase',
        color: 'text.secondary',
    } as const;

    const columnCount = props.inclusiveShifts ? 4 : 3;

    return (
        <Dialog open onClose={props.onClose} fullWidth maxWidth="md">
            <DialogTitle sx={{ px: 3, pt: 2.5, pb: 1.5 }}>
                <Stack direction="row" spacing={1.5}
                       sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                        <Typography variant="h6" component="span">
                            Shifts to highlight
                        </Typography>
                        { !!isUpdating && <CircularProgress size={16} /> }
                    </Stack>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {visibleShifts.length} shown
                    </Typography>
                </Stack>
            </DialogTitle>

            <Stack direction="row" spacing={1.5} useFlexGap
                   sx={{ px: 3, pb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextField
                    size="small"
                    placeholder={
                        props.inclusiveShifts ? 'Filter shifts or teams…' : 'Filter shifts…'
                    }
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    slotProps={{
                        input: {
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" color="action" />
                                </InputAdornment>
                            ),
                            endAdornment: !!search && (
                                <InputAdornment position="end">
                                    <IconButton size="small" edge="end" aria-label="Clear filter"
                                                onClick={() => setSearch('')}>
                                        <CloseIcon fontSize="small" />
                                    </IconButton>
                                </InputAdornment>
                            ),
                        },
                    }}
                    sx={{
                        flex: 1,
                        minWidth: 160,
                        '& .MuiInputBase-root': {
                            height: kControlHeight,
                            fontSize: '0.8125rem',
                        },
                    }} />

                <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={filter}
                    onChange={handleFilterChange}
                    sx={{
                        height: kControlHeight,
                        flexShrink: 0,
                        '& .MuiToggleButton-root': {
                            height: kControlHeight,
                            py: 0,
                            px: 1.25,
                            fontSize: '0.8125rem',
                            lineHeight: 1,
                            textTransform: 'none',
                            whiteSpace: 'nowrap',
                        },
                    }}>
                    <ToggleButton value="all">
                        All ({counts.all})
                    </ToggleButton>
                    <ToggleButton value="attention">
                        Needs attention ({counts.attention})
                    </ToggleButton>
                    <ToggleButton value="selected">
                        Selected ({counts.selected})
                    </ToggleButton>
                </ToggleButtonGroup>
            </Stack>

            <DialogContent dividers sx={{ p: 0, maxHeight: 440, overflowX: 'hidden' }}>
                <Table size="small" stickyHeader sx={{ tableLayout: 'fixed', width: '100%' }}>
                    <TableHead>
                        <TableRow>
                            <TableCell sx={{ pl: '19px', pr: 0.5, width: 46, py: 0.75 }} />
                            <TableCell sx={{ ...headerCellSx, pl: 1, pr: 1.5 }}>
                                Shift
                            </TableCell>
                            { !!props.inclusiveShifts &&
                                <TableCell sx={{ ...headerCellSx, px: 1.5, width: 170 }}>
                                    Team
                                </TableCell> }
                            <TableCell align="right"
                                       sx={{ ...headerCellSx, pl: 1.5, pr: 3, width: 156 }}>
                                Scheduled
                            </TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        { !visibleShifts.length &&
                            <TableRow>
                                <TableCell colSpan={columnCount} align="center"
                                           sx={{ py: 4, color: 'text.secondary' }}>
                                    No matching shifts
                                </TableCell>
                            </TableRow> }

                        { visibleShifts.map(shift => {
                            const checked = highlightedSet.has(shift.id);
                            const team = props.teams[shift.team];
                            const statusTooltip =
                                shift.warning ||
                                (shift.status === 'complete' ? 'Fully scheduled' : 'Unscheduled');

                            return (
                                <TableRow
                                    key={shift.id}
                                    hover
                                    selected={checked}
                                    onClick={() => handleToggle(shift.id)}
                                    sx={{
                                        cursor: 'pointer',
                                        '&:last-child td': { borderBottom: 0 },
                                    }}>
                                    <TableCell sx={{ pl: '19px', pr: 0.5, py: 0.5 }}>
                                        <Checkbox size="small" checked={checked} tabIndex={-1}
                                                  disableRipple sx={{ p: '3px' }} />
                                    </TableCell>

                                    <TableCell sx={{ pl: 1, pr: 1.5, py: 0.5 }}>
                                        <Stack direction="row" spacing={1}
                                               sx={{ alignItems: 'center', minWidth: 0 }}>
                                            <Box sx={{
                                                width: 10,
                                                height: 10,
                                                borderRadius: '2px',
                                                border: '1px solid',
                                                borderColor: 'divider',
                                                backgroundColor: shift.color,
                                                flexShrink: 0,
                                            }} />
                                            <Typography variant="body2" noWrap title={shift.label}>
                                                {shift.label}
                                            </Typography>
                                        </Stack>
                                    </TableCell>

                                    { !!props.inclusiveShifts &&
                                        <TableCell sx={{ px: 1.5, py: 0.5 }}>
                                            <Stack direction="row" spacing={0.75}
                                                   sx={{ alignItems: 'center', minWidth: 0 }}>
                                                <Box sx={{
                                                    width: 8,
                                                    height: 8,
                                                    borderRadius: '50%',
                                                    backgroundColor: team?.color,
                                                    flexShrink: 0,
                                                }} />
                                                <Typography variant="body2" noWrap
                                                            title={team?.label}
                                                            sx={{ color: 'text.secondary' }}>
                                                    {team?.label}
                                                </Typography>
                                            </Stack>
                                        </TableCell> }

                                    <TableCell align="right"
                                               sx={{
                                                   pl: 1.5,
                                                   pr: 3,
                                                   py: 0.5,
                                                   whiteSpace: 'nowrap',
                                               }}>
                                        <Stack direction="row" spacing={1}
                                               sx={{
                                                   alignItems: 'center',
                                                   justifyContent: 'flex-end',
                                               }}>
                                            <Typography
                                                variant="body2"
                                                sx={{
                                                    color: getStatusColor(shift.status),
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}>
                                                {formatCoverage(shift)}
                                            </Typography>
                                            <Tooltip title={statusTooltip}>
                                                <Box component="span" sx={{ display: 'inline-flex' }}>
                                                    { shift.status === 'error' &&
                                                        <ErrorOutlinedIcon fontSize="small"
                                                                           color="error" /> }
                                                    { shift.status === 'warning' &&
                                                        <WarningAmberIcon fontSize="small"
                                                                          color="warning" /> }
                                                    { shift.status === 'complete' &&
                                                        <CheckIcon fontSize="small"
                                                                   color="success" /> }
                                                </Box>
                                            </Tooltip>
                                        </Stack>
                                    </TableCell>
                                </TableRow>
                            );
                        }) }
                    </TableBody>
                </Table>
            </DialogContent>

            <DialogActions sx={{ px: 3, py: 1.5, justifyContent: 'space-between' }}>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    { counts.selected === 0 && 'No shifts highlighted' }
                    { counts.selected === 1 && '1 shift highlighted' }
                    { counts.selected > 1 && `${counts.selected} shifts highlighted` }
                </Typography>
                <Stack direction="row" spacing={1}>
                    <Button onClick={handleClear} loading={isClearing}
                            disabled={counts.selected === 0} size="small">
                        Clear all
                    </Button>
                    <Button onClick={props.onClose} size="small">
                        Close
                    </Button>
                </Stack>
            </DialogActions>
        </Dialog>
    );
}
