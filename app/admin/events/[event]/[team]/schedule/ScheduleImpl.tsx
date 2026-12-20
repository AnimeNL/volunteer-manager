// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useContext, useMemo, useState } from 'react';

import { SelectElement } from '@proxy/react-hook-form-mui';
import { TimePickerElement } from '@proxy/react-hook-form-mui-date-pickers';

import type { PopoverPosition } from '@mui/material/Popover';
import Button from '@mui/material/Button';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import Divider from '@mui/material/Divider';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import Grid from '@mui/material/Grid';
import HistoryIcon from '@mui/icons-material/History';
import IconButton from '@mui/material/IconButton';
import InfoIcon from '@mui/icons-material/Info';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import Paper from '@mui/material/Paper';
import PendingActionsIcon from '@mui/icons-material/PendingActions';
import Skeleton from '@mui/material/Skeleton';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Tooltip from '@mui/material/Tooltip';

import type { AdminScheduleEvent } from './ScheduleContext';
import type { ExtractContext } from '@app/admin/components/DataTable';
import type { ScheduleEvent, ScheduleEventMutation, ScheduleMarker, ScheduleResource }
    from '@app/admin/components/Schedule';
import type { ScheduleHistoryDataSource } from './ScheduleHistoryDataSource';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { Schedule } from '@app/admin/components/Schedule';
import { ScheduleContext } from './ScheduleContext';
import { ScheduleHistoryTable } from './ScheduleHistoryTable';
import { dayjs } from '@lib/DateTime';
import { useWindowHeight } from '@app/admin/lib/useWindowHeight';

import { updateScheduleSettings } from './ScheduleActions';

/**
 * Builds the CSS custom property overrides for the "Open shifts" timeline group header.
 */
function createOpenShiftsGroupStyles(
    fallbackAccent: string,
    bgPercentage: number,
    hoverPercentage: number,
    textMix: string)
{
    const accent = 'var(--acon-timeline-accent)';
    const surface = 'var(--acon-timeline-surface)';
    return {
        '--acon-timeline-accent': `var(--mui-palette-info-main, ${fallbackAccent})`,
        '--acon-timeline-group-bg':
            `color-mix(in srgb, ${accent} ${bgPercentage}%, ${surface})`,
        '--acon-timeline-group-bg-hover':
            `color-mix(in srgb, ${accent} ${hoverPercentage}%, ${surface})`,
        '--acon-timeline-group-text': `color-mix(in srgb, ${accent} ${textMix})`,
    };
}

/**
 * Background color to issue to markers on the schedule, depending on what they represent.
 */
const kMarkerBackgroundColor = {
    avoid: 'var(--acon-timeline-marker-avoid)',
    unavailable: 'var(--acon-timeline-marker-unavailable)',
    'highlight-demand': 'var(--acon-timeline-marker-highlight-demand)',
    'highlight-timeslot': 'var(--acon-timeline-marker-highlight-timeslot)',
};

/**
 * Returns the CSS class name for a scheduled shift based on its offer/open status.
 */
function getEventCssClass(shift: {
    available?: boolean;
    offerRequested?: boolean;
    resource?: number | string | Array<number | string>;
}): string | undefined {
    if (!!shift.available && shift.resource !== 0)
        return 'acon-schedule-event-open';

    if (shift.offerRequested)
        return 'acon-schedule-event-offer-requested';

    return undefined;
}

/**
 * Props accepted by the <ScheduleImpl> component.
 */
interface ScheduleImplProps {
    /**
     * Context that should be provided to the history dialog.
     */
    historyContext: ExtractContext<ScheduleHistoryDataSource>;

    /**
     * Data source that powers the schedule history table.
     */
    historySource: ScheduleHistoryDataSource;

    /**
     * Whether the schedule should be displayed in read-only mode.
     */
    readOnly?: boolean;

    /**
     * Default expansion state of each of the sections shown in the schedule. Persists for the user.
     */
    sections: Record<string, boolean>;
}

/**
 * The <ScheduleImpl> component displays the actual volunteering schedule. It uses a scheduling
 * component from our calendar library, and shows all the volunteers and shifts in chronological
 * order. Furthermore, it supports all filtering options elsewhere in the user interface.
 */
export function ScheduleImpl(props: ScheduleImplProps) {
    const { readOnly } = props;

    const [ sections, setSections ] = useState<Record<string, boolean>>(props.sections);

    const context = useContext(ScheduleContext);

    // ---------------------------------------------------------------------------------------------
    // Compose the resources that should be shown on the schedule
    // ---------------------------------------------------------------------------------------------

    const { events, markers } = useMemo(() => {
        const events: ScheduleEvent[] = [];
        const markers: ScheduleMarker[] = [];

        if (!!context.schedule) {
            for (const marker of context.schedule.markers) {
                markers.push({
                    ...marker,
                    background: kMarkerBackgroundColor[marker.type],
                });
            }

            for (const shift of context.schedule.shifts) {
                events.push({
                    ...shift,
                    cssClass: getEventCssClass(shift),
                });
            }
        }

        return { events, markers };

    }, [ context.schedule ]);

    const resources = useMemo(() => {
        const resources: ScheduleResource[] = [];

        if (!!context.schedule) {
            for (const resource of context.schedule.resources) {
                resources.push({
                    ...resource,
                    children: resource.children.map(child => ({
                        ...child,
                        cssClass: child.new ? 'acon-timeline-new-volunteer' : undefined,
                    })),
                    collapsed: sections[resource.name] ?? resource.collapsed,
                    cssClass:
                        resource.id === 'open-shifts' ? 'acon-timeline-open-shifts' : undefined,
                    eventCreation: false,
                    name: `${resource.name} (${resource.children.length})`,
                    originalName: resource.name,
                });
            }
        }

        return resources;

    }, [ context.schedule, sections ]);

    const { recentShifts, shifts } = useMemo(() => {
        const recentShifts: { id: number; label: string; color: string }[] = [];
        const shifts: { id: number; label: string; color: string }[] = [];

        if (!!context.schedule) {
            for (const shiftId of context.schedule.metadata.recent) {
                const shift = context.schedule.metadata.shifts.find(v => v.id === shiftId);
                if (!shift)
                    continue;  // the |shift| no longer exists

                recentShifts.push(shift);
            }

            for (const shift of context.schedule.metadata.shifts) {
                if (!context.inclusiveShifts && !shift.localTeam)
                    continue;  // ignore this shift

                shifts.push(shift);
            }
        }

        return { recentShifts, shifts };

    }, [ context.inclusiveShifts, context.schedule ]);

    // ---------------------------------------------------------------------------------------------
    // Interaction: double click -> shift settings dialog
    // ---------------------------------------------------------------------------------------------

    type DialogResolver = undefined | ((mutation?: ScheduleEventMutation) => void);

    const [ dialogEvent, setDialogEvent ] = useState<ScheduleEvent | undefined>();
    const [ dialogResolver, setDialogResolver ] = useState<DialogResolver>();

    const handleShiftDialogClose = () => {
        setDialogEvent(undefined);
        if (!!dialogResolver) {
            dialogResolver(/* do nothing */);
            setDialogResolver(undefined);
        }
    };

    const handleShiftDialogDelete = () => {
        if (!dialogEvent || !dialogResolver)
            return;

        dialogResolver({ delete: true });
        setDialogResolver(undefined);
        setDialogEvent(undefined);
    };

    const handleShiftDialogUpdate = async (event: ScheduleEvent) => {
        if (!dialogEvent || !dialogResolver)
            return { success: false, error: 'Context on the selected shift has been lost.' };

        for (const shift of shifts) {
            if (shift.id !== event.shiftId)
                continue;

            let start = event.start;
            if (dayjs.isDayjs(event.startTime))
                start = event.startTime.toISOString();

            let end = event.end;
            if (dayjs.isDayjs(event.endTime))
                end = event.endTime.toISOString();

            dialogResolver({
                update: {
                    ...event,
                    shiftId: shift.id,
                    title: shift.label,
                    color: shift.color,
                    start, end,
                }
            });

            setDialogResolver(undefined);
            setDialogEvent(undefined);

            return { success: true, close: true };
        }

        return { success: false, error: 'You need to select a shift to assign them to!' };
    };

    const handleDoubleClick = async (event: ScheduleEvent) => {
        return new Promise<ScheduleEventMutation | undefined>(resolve => {
            setDialogEvent(event);
            setDialogResolver(() => resolve);
        });
    };

    const dialogDefaultValues = useMemo(() => {
        if (!dialogEvent)
            return {};

        return {
            ...dialogEvent,
            shiftId: dialogEvent.shiftId,
            startTime: dayjs(dialogEvent.start).tz(context.schedule?.timezone),
            endTime: dayjs(dialogEvent.end).tz(context.schedule?.timezone),
        };
    }, [ context.schedule?.timezone, dialogEvent ]);

    // ---------------------------------------------------------------------------------------------
    // Interaction: right click -> history
    // ---------------------------------------------------------------------------------------------

    const [ historyDialogEvent, setHistoryDialogEvent ] = useState<ScheduleEvent | undefined>();

    const handleHistoryDialogClose = () => {
        setHistoryDialogEvent(undefined);
    };

    // ---------------------------------------------------------------------------------------------
    // Interaction: right click -> recent shift context menu
    // ---------------------------------------------------------------------------------------------

    type ContextMenuResolver = undefined | ((mutation?: ScheduleEventMutation) => void);

    const [ contextMenuEvent, setContextMenuEvent ] = useState<ScheduleEvent | undefined>();
    const [ contextMenuPosition, setContextMenuPosition ] = useState<PopoverPosition | undefined>();
    const [ contextMenuResolver, setContextMenuResolver ] = useState<ContextMenuResolver>();

    const handleRightClickMenuRemove = () => {
        if (!contextMenuEvent || !contextMenuResolver)
            return;

        contextMenuResolver({ delete: true });
        setContextMenuEvent(undefined);
    };

    const handleRightClickMenuDetails = () => {
        if (!contextMenuEvent || !contextMenuResolver)
            return;

        setContextMenuEvent(undefined);

        handleDoubleClick(contextMenuEvent).then(mutation => {
            if (!!contextMenuResolver)
                contextMenuResolver(mutation);
        });
    };

    const handleRightClickMenuHistory = () => {
        if (!contextMenuEvent || !contextMenuResolver)
            return;

        setHistoryDialogEvent(contextMenuEvent);

        contextMenuResolver(/* do nothing */);
        setContextMenuEvent(undefined);
    };

    const applyContextMenuUpdate = (patch: Partial<AdminScheduleEvent>) => {
        if (!contextMenuEvent || !contextMenuResolver)
            return;

        const updated: AdminScheduleEvent = {
            ...contextMenuEvent as AdminScheduleEvent,
            ...patch,
        };
        contextMenuResolver({
            update: {
                ...updated,
                cssClass: getEventCssClass(updated),
            } as ScheduleEventMutation['update'],
        });
        setContextMenuEvent(undefined);
    };

    const handleRightClickMenuApproveOffer = () => {
        applyContextMenuUpdate({ available: true, offerRequested: false });
    };

    const handleRightClickMenuDismissOffer = () => {
        applyContextMenuUpdate({ offerRequested: false });
    };

    const handleRightClickMenuToggleAvailable = () => {
        const current = contextMenuEvent as AdminScheduleEvent | undefined;
        if (!current)
            return;

        applyContextMenuUpdate({ available: !current.available });
    };

    const handleRightClickMenuSelect = (shiftId: number) => {
        if (!contextMenuEvent || !contextMenuResolver)
            return;

        for (const shift of shifts) {
            if (shift.id !== shiftId)
                continue;

            contextMenuResolver({
                update: {
                    ...contextMenuEvent,
                    shiftId: shift.id,
                    title: shift.label,
                    color: shift.color,
                }
            });
        }

        setContextMenuEvent(undefined);
    };

    const handleRightClickMenuClose = () => {
        setContextMenuEvent(undefined);
        if (!!contextMenuResolver)
            contextMenuResolver(/* do nothing */);
    };

    const handleRightClick = async (event: ScheduleEvent, domEvent: React.MouseEvent<HTMLElement>) => {
            return new Promise<ScheduleEventMutation | undefined>(resolve => {
                setContextMenuEvent(event);
                setContextMenuPosition({
                    top: domEvent.clientY,
                    left: domEvent.clientX,
                });

                setContextMenuResolver(() => resolve);
            });
        };

    // ---------------------------------------------------------------------------------------------
    // Interaction: Collapse and/or expand resources
    // ---------------------------------------------------------------------------------------------

    const handleExpansionChange = (resource: ScheduleResource, expanded: boolean) => {
        const updatedSections = { ...sections, [resource.originalName]: !expanded };
        setSections(updatedSections);

        updateScheduleSettings({ expandSections: JSON.stringify(updatedSections) }).catch(error => {
            console.error(`Unable to store user settings: ${error}`);
        });
    };

    // ---------------------------------------------------------------------------------------------

    const windowHeight = useWindowHeight();

    if (!context.schedule || !resources.length) {
        return (
            <Paper sx={{ p: 2 }}>
                <Skeleton animation="wave" height={12} width="91%" />
                <Skeleton animation="wave" height={12} width="98%" />
                <Skeleton animation="wave" height={12} width="93%" />
                <Skeleton animation="wave" height={12} width="85%" />
            </Paper>
        );
    }

    const eventDefaults: Partial<ScheduleEvent> = {
        title: 'Unscheduled',
        color: '#760707',
    };

    let height: number | undefined = undefined;

    // Determine the maximum height of the schedule component, to allow both the horizontal and
    // (when necessary) the vertical scrollbars to be visible at once. However, only enforce a
    // height when this is actually required, based on the number of resources in the schedule.
    if (windowHeight > 450) {
        let estimatedScheduleHeight = /* header= */ 125;
        for (const resource of resources) {
            estimatedScheduleHeight += /* section header= */ 32;
            if (!!resource.children)
                estimatedScheduleHeight += resource.children.length * /* resource =*/ 32;
        }

        // Substract 100 from the `windowHeight` to ensure that the essential UI around the tool
        // is still visible. This isn't an exact number, and the user will have to scroll anyway.
        const maximumScheduleHeight = windowHeight - 130;

        if (estimatedScheduleHeight >= maximumScheduleHeight)
            height = maximumScheduleHeight;
    }

    const renderResource = (resource: ScheduleResource) => {
        if (resource.isParent || typeof resource.id !== 'number' || resource.id === 0 || readOnly)
            return <span>{resource.name}</span>;

        const unnotified =
            typeof resource.unnotifiedChanges === 'number' ? resource.unnotifiedChanges : 0;
        const muted = Boolean(resource.notificationsMuted) || context.muteNotifications;
        const showHighlight = !muted && unnotified > 0;
        const hasAutoChannel = Boolean(resource.reminderChannel);
        const tooltip = showHighlight
            ? `${unnotified} unnotified shift change${unnotified === 1 ? '' : 's'}: click to notify`
            : `Notify ${resource.name} of schedule changes`;

        const resourceId = resource.id;
        return (
            <>
                <Tooltip title={tooltip} arrow>
                    <IconButton
                        size="small"
                        className={ showHighlight
                            ? 'acon-resource-notify'
                            : 'acon-resource-notify acon-resource-notify-idle' }
                        color={ showHighlight ? 'warning' : 'default' }
                        onClick={event => {
                            event.stopPropagation();
                            context.openNotifyDialog?.({ id: resourceId, name: resource.name });
                        }}
                        aria-label={tooltip}>
                        { !!hasAutoChannel &&
                            <NotificationsActiveOutlinedIcon sx={{ fontSize: 15 }} /> }
                        { !hasAutoChannel &&
                            <EmailOutlinedIcon sx={{ fontSize: 15 }} /> }
                    </IconButton>
                </Tooltip>
                <span>{resource.name}</span>
            </>
        );
    };

    return (
        <Paper sx={theme => ({
            overflow: 'hidden',
            '& .acon-sidebar-hours': { opacity: 0.75 },
            '& .acon-sidebar-hours.scant': { color: theme.palette.info.main },
            '& .acon-sidebar-hours.ideal': { color: theme.palette.success.main },
            '& .acon-sidebar-hours.surplus': { color: theme.palette.warning.dark },
            '& .acon-sidebar-hours.excessive': { color: theme.palette.error.main },
            '& .mbsc-timeline-resource': {
                position: 'relative',
            },
            '& .mbsc-timeline-resource.acon-timeline-new-volunteer': {
                boxShadow: 'inset 3px 0 0 #00b8d4',
            },
            '& .acon-resource-notify': {
                position: 'absolute',
                left: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                padding: '2px',
            },
            '& .acon-resource-notify-idle': {
                opacity: 0.28,
                transition: 'opacity 120ms ease',
            },
            '& .mbsc-timeline-resource:hover .acon-resource-notify-idle, & .mbsc-timeline-resource:focus-within .acon-resource-notify-idle': {
                opacity: 0.9,
            },
            '& .mbsc-material.mbsc-eventcalendar .acon-timeline-open-shifts':
                createOpenShiftsGroupStyles('#0288d1', 10, 16, '65%, #000'),
            '& .mbsc-material-dark.mbsc-eventcalendar .acon-timeline-open-shifts':
                createOpenShiftsGroupStyles('#29b6f6', 14, 22, '30%, #fff'),
            '& .mbsc-material.mbsc-eventcalendar .acon-schedule-event-open .mbsc-schedule-event-background': {
                border: '1.5px dashed rgba(0, 0, 0, 0.6)',
                boxSizing: 'border-box',
            },
            '& .mbsc-material-dark.mbsc-eventcalendar .acon-schedule-event-open .mbsc-schedule-event-background': {
                border: '1.5px dashed rgba(255, 255, 255, 0.85)',
                boxSizing: 'border-box',
            },
            '& .acon-schedule-event-open .mbsc-schedule-event-title::before': {
                content: '"⇄ "',
            },
            '& .acon-schedule-event-offer-requested .mbsc-schedule-event-background': {
                border: '1.5px solid #ffca28',
                boxSizing: 'border-box',
            },
            '& .acon-schedule-event-offer-requested .mbsc-schedule-event-title::before': {
                content: '"⏳ "',
            },
        })}>

            <Schedule min={context.schedule.min} max={context.schedule.max} readOnly={readOnly}
                      events={events} eventDefaults={eventDefaults} eventOverlap={false}
                      onChange={context.processMutation} onRightClick={handleRightClick}
                      onResourceExpansionChange={handleExpansionChange} height={height}
                      onDoubleClick={handleDoubleClick} markers={markers} resources={resources}
                      renderResource={renderResource}
                      displayTimezone={context.schedule.timezone} subject="shift" renderSidebar />

            <ResponsiveFormDialog defaultValues={dialogDefaultValues}
                                  onClose={handleShiftDialogClose}
                                  onSubmit={handleShiftDialogUpdate}
                                  open={!!dialogEvent}
                                  submitLabel="Update"
                                  title="Select a shift"
                                  additionalButtons={
                                      <Button color="error" onClick={handleShiftDialogDelete}
                                              size="small" variant="contained">
                                          Delete
                                      </Button>
                                  }>
                <Grid container spacing={2}>
                    <Grid size={{ xs: 12 }}>
                        <SelectElement name="shiftId" options={shifts} size="small" fullWidth />
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                        <TimePickerElement name="startTime"
                                           inputProps={{ size: 'small', fullWidth: true }} />
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                        <TimePickerElement name="endTime"
                                           inputProps={{ size: 'small', fullWidth: true }} />
                    </Grid>
                </Grid>
            </ResponsiveFormDialog>

            { !!historyDialogEvent &&
                <ResponsiveDialog open onClose={handleHistoryDialogClose}
                                  title={`${historyDialogEvent.title} shift history`}>
                    <ScheduleHistoryTable
                        source={props.historySource}
                        context={{
                            ...props.historyContext,
                            scheduleId: Number(historyDialogEvent.id),
                        }} />
                </ResponsiveDialog> }

            { !!contextMenuEvent &&
                <Menu open onClose={handleRightClickMenuClose}
                      anchorReference="anchorPosition" anchorPosition={contextMenuPosition}
                      slotProps={{ list: { dense: true } }}>
                    <MenuItem onClick={handleRightClickMenuDetails}>
                        <ListItemIcon>
                            <InfoIcon fontSize="small" />
                        </ListItemIcon>
                        Details…
                    </MenuItem>
                    <MenuItem onClick={handleRightClickMenuHistory}>
                        <ListItemIcon>
                            <HistoryIcon fontSize="small" />
                        </ListItemIcon>
                        History…
                    </MenuItem>
                    { !!contextMenuEvent.shiftId &&
                        <MenuItem component={Link}
                                  href={`./shifts/${contextMenuEvent.shiftId}`} target="_blank">
                            <ListItemIcon>
                                <PendingActionsIcon fontSize="small" />
                            </ListItemIcon>
                            Shift
                        </MenuItem> }
                    { !readOnly &&
                        contextMenuEvent.resource !== 0 &&
                        !!(contextMenuEvent as AdminScheduleEvent).offerRequested &&
                        <>
                            <MenuItem onClick={handleRightClickMenuApproveOffer}>
                                <ListItemIcon>
                                    <CheckCircleOutlinedIcon fontSize="small" />
                                </ListItemIcon>
                                Approve offer (mark available)
                            </MenuItem>
                            <MenuItem onClick={handleRightClickMenuDismissOffer}>
                                <ListItemIcon>
                                    <CancelOutlinedIcon fontSize="small" />
                                </ListItemIcon>
                                Dismiss offer request
                            </MenuItem>
                        </> }
                    { context.schedule.metadata.openShiftsEnabled &&
                        !readOnly &&
                        contextMenuEvent.resource !== 0 &&
                        !(contextMenuEvent as AdminScheduleEvent).offerRequested &&
                        <MenuItem onClick={handleRightClickMenuToggleAvailable}>
                            <ListItemIcon>
                                <SwapHorizIcon fontSize="small" />
                            </ListItemIcon>
                            { (contextMenuEvent as AdminScheduleEvent).available
                                ? 'Withdraw from open shifts'
                                : 'Offer up for grabs' }
                        </MenuItem> }
                    <MenuItem onClick={handleRightClickMenuRemove}>
                        <ListItemIcon>
                            <DeleteForeverIcon fontSize="small" />
                        </ListItemIcon>
                        Remove
                    </MenuItem>
                    { recentShifts.length > 0 && <Divider /> }
                    { recentShifts.map(shift =>
                        <MenuItem key={shift.id}
                                  onClick={ () => handleRightClickMenuSelect(shift.id) }>
                            <ListItemIcon>
                                <CompareArrowsIcon fontSize="small" />
                            </ListItemIcon>
                            {shift.label}
                        </MenuItem> )}
                </Menu> }

        </Paper>
    );
}
