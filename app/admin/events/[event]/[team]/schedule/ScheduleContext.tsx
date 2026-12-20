// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type React from 'react';
import Link from '@app/LinkProxy';
import { createContext, useMemo, useState } from 'react';
import useSWR from 'swr';

import Alert from '@mui/material/Alert';
import Badge from '@mui/material/Badge';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import NotificationsOffOutlinedIcon from '@mui/icons-material/NotificationsOffOutlined';
import PendingActionsIcon from '@mui/icons-material/PendingActions';
import PeopleIcon from '@mui/icons-material/People';
import ScheduleIcon from '@mui/icons-material/Schedule';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Switch from '@mui/material/Switch';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';

import type { ChangeEventContext, ScheduleEvent } from '@app/admin/components/Schedule';
import type { GetScheduleResult } from './ScheduleActions';
import { NotifyScheduleChangeDialog } from './NotifyScheduleChangeDialog';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { ScheduleHighlightDialog } from './ScheduleHighlightDialog';
import { Section } from '@app/admin/components/Section';
import { formatDate } from '@lib/Temporal';

import { createScheduleEntry, deleteScheduleEntry, getSchedule, updateScheduleEntry,
    updateScheduleSettings } from './ScheduleActions';
import { updateVolunteerNotificationState } from './ScheduleNotificationActions';

/**
 * Schedule event enriched with admin-specific availability and shift-offer metadata.
 */
export type AdminScheduleEvent = ScheduleEvent & {
    available?: boolean;
    offerRequested?: boolean;
};

/**
 * Information regarding the schedule context.
 */
interface ScheduleInfo {
    /**
     * Whether it should be possible to schedule shifts owned by the other teams.
     */
    inclusiveShifts: boolean;

    /**
     * Whether shift change notification indicators are muted for the signed-in lead.
     */
    muteNotifications: boolean;

    /**
     * Opens the notification dialog for the given volunteer.
     */
    openNotifyDialog?: (volunteer: { id: number; name: string }) => void;

    /**
     * Processes the mutation described in the given `context`. Will be `undefined` when the
     * schedule context has not been initialised yet.
     */
    processMutation?: (events: ScheduleEvent[], change: ChangeEventContext) => void;

    /**
     * The schedule, as it was retrieved from the server. Updates periodically.
     */
    schedule?: GetScheduleResult;
}

/**
 * Export the context through which schedule settings will be managed. Settings will persist across
 * browsing sessions for the signed in user.
 */
export const ScheduleContext = createContext<ScheduleInfo>({
    inclusiveShifts: false,
    muteNotifications: false,
});

/**
 * SWR key tuple used to retrieve the schedule from the server.
 */
type ScheduleFetcherKey = [
    key: 'admin-schedule',
    event: string,
    team: string,
    date: string | undefined,
    highlights: string | undefined,
];

/**
 * Fetcher used to retrieve the schedule from the server.
 */
async function scheduleFetcher([ , event, team, date, highlights ]: ScheduleFetcherKey) {
    const response = await getSchedule(event, team, {
        date: date || undefined,
        highlights: highlights || undefined,
    });

    if (!response.success)
        throw new Error(response.error ?? 'The schedule could not be updated');

    return response.schedule;
}

/**
 * Props accepted by the <ScheduleContextImpl> component.
 */
interface ScheduleContextImplProps {
    /**
     * Information about the event for which the schedule is being shown.
     */
    event: {
        shortName: string;
        slug: string;
        startTime: string;
        endTime: string;
    };

    /**
     * Information about the team for which the schedule is being shown.
     */
    team: {
        slug: string;
        title: string;
    };

    /**
     * Default values that should be set in the context.
     */
    defaultContext: ScheduleInfo & { date?: string; highlightedShifts?: string };

    /**
     * Whether the schedule is displayed in read-only mode due to lack of update privileges.
     */
    readOnly?: boolean;

    /**
     * Whether volunteers are allowed to offer up scheduled shifts through the schedule portal.
     */
    shiftOffersEnabled?: boolean;
}

/**
 * The <ScheduleContextImpl> component hosts the schedule context, based on which the views that are
 * part of this tool will operate. Visibility of specific days and other teams is part of that.
 */
export function ScheduleContextImpl(props: React.PropsWithChildren<ScheduleContextImplProps>) {
    const { defaultContext } = props;

    // ---------------------------------------------------------------------------------------------

    // Computes the dates that are available within the schedule—based within the event's start and
    // end dates included in `props.event`. Will be represented as a Set of strings.
    const availableDays = useMemo(() => {
        const firstDay = Temporal.ZonedDateTime.from(props.event.startTime).toPlainDate();
        const lastDay = Temporal.ZonedDateTime.from(props.event.endTime).toPlainDate();

        const availableDays: { date: string, label: string }[] = [];

        if (Temporal.PlainDate.compare(firstDay, lastDay) > 0)
            throw new Error(`Cannot show available dates when ${firstDay} comes before ${lastDay}`);

        let currentDay = firstDay;
        while (Temporal.PlainDate.compare(currentDay, lastDay) <= 0) {
            availableDays.push({
                date: currentDay.toString(),
                label: formatDate(currentDay, 'dddd'),
            });

            currentDay = currentDay.add({ days: 1 });
        }

        return availableDays;

    }, [ props.event ]);

    // ---------------------------------------------------------------------------------------------

    // Initialise the state based on the `props`. The `date` will be validated on initialisation as
    // the setting may be persisted across events.
    const [ inclusiveShifts, setInclusiveShifts ] = useState(defaultContext.inclusiveShifts);
    const [ muteNotifications, setMuteNotifications ] = useState(defaultContext.muteNotifications);
    const [ notifyVolunteer, setNotifyVolunteer ] =
        useState<{ id: number; name: string } | undefined>();
    const [ markAllOpen, setMarkAllOpen ] = useState<boolean>(false);
    const [ markAllLoading, setMarkAllLoading ] = useState<boolean>(false);
    const [ notifMenuAnchor, setNotifMenuAnchor ] = useState<HTMLElement | null>(null);
    const [ date, setDate ] = useState<string | undefined>(() => {
        for (const { date } of availableDays) {
            if (date === props.defaultContext.date)
                return date;
        }

        return undefined;
    });

    // Called when the selected `date` has changed. The given `date` may either be a string when a
    // particular button has been selected, or `undefined` when all buttons have been unselected.
    const handleDateChange = (event: unknown, date?: string) => {
        setDate(date ?? undefined);
        updateScheduleSettings({ date: date || '' })
            .catch(error => console.error(`Unable to save a setting: ${error}`));
    };

    // Called when the inclusive shifts setting has changed. This means that shifts from other teams
    // can now be scheduled for volunteers in this team.
    const handleInclusiveShiftsChange = (event: unknown, inclusiveShifts: boolean) => {
        setInclusiveShifts(!!inclusiveShifts);
        updateScheduleSettings({ inclusiveShifts })
            .catch(error => console.error(`Unable to save a setting: ${error}`));
    };

    const handleToggleMuteNotifications = () => {
        const nextMuted = !muteNotifications;
        setMuteNotifications(nextMuted);
        updateScheduleSettings({ muteNotifications: nextMuted })
            .catch(error => console.error(`Unable to save a setting: ${error}`));
    };

    // ---------------------------------------------------------------------------------------------

    const [ highlightedShifts, setHighlightedShifts ] = useState<string | undefined>(
        defaultContext.highlightedShifts);

    // Load the schedule using SWR. The key will be composed based on the props, the date, and any
    // highlighted shifts, following which we will acquire the necessary information from the server.
    const swrKey: ScheduleFetcherKey = [
        'admin-schedule',
        props.event.slug,
        props.team.slug,
        date,
        highlightedShifts,
    ];

    const { data, error, isLoading, mutate } = useSWR<GetScheduleResult | undefined>(
        swrKey, scheduleFetcher, {
            keepPreviousData: true,
            refreshInterval: /* ms= */ 15 * 1000,
        });

    // ---------------------------------------------------------------------------------------------

    const [ isProcessingChange, setProcessingChange ] = useState<boolean>(false);
    const [ processingError, setProcessingError ] = useState<string | undefined>();

    // Called when the `change` has been made to the schedule. It will be communicated with the
    // server, after which the fetched schedule will be invalidated.
    async function processMutation(events: unknown, change: ChangeEventContext) {
        setProcessingChange(true);
        setProcessingError(undefined);

        let response: { success: boolean; error?: string };
        try {
            if ('created' in change) {
                response = await createScheduleEntry(props.event.slug, props.team.slug, {
                    userId: change.created.resource! as number,
                    shiftId: change.created.shiftId,
                    start: change.created.start,
                    end: change.created.end,
                });
            } else if ('deleted' in change) {
                response = await deleteScheduleEntry(
                    props.event.slug, props.team.slug, change.deleted.id);
            } else if ('updated' in change) {
                const updated = change.updated as AdminScheduleEvent;
                response = await updateScheduleEntry(
                    props.event.slug, props.team.slug, updated.id, {
                        userId: updated.resource! as number,
                        shiftId: updated.shiftId,
                        available: updated.available,
                        offerRequested: updated.offerRequested,
                        start: updated.start,
                        end: updated.end,
                    });
            } else {
                setProcessingError(`Invalid change given: ${'' + change}`);
                setProcessingChange(false);
                mutate();
                return;
            }
        } catch (error: any) {
            setProcessingError(error?.message ?? 'Unable to update the schedule');
            setProcessingChange(false);
            mutate();
            return;
        }

        if (!response.success)
            setProcessingError(response.error ?? 'Unable to update the schedule');

        setProcessingChange(false);
        mutate();  // invalidate the `schedule`
    }

    // Closes the processing error that's shown, if any.
    const doCloseError = () => setProcessingError(undefined)

    // ---------------------------------------------------------------------------------------------

    const [ highlightDialogOpen, setHighlightDialogOpen ] = useState<boolean>(false);

    const handleHighlightDialogClose = () => setHighlightDialogOpen(false);
    const handleHighlightDialogOpen = () => setHighlightDialogOpen(true);

    const handleUpdateHighlightedShifts = async (shiftIds: number[]) => {
        setHighlightedShifts(shiftIds.join(','));
        await mutate();  // invalidate the `schedule`
    };

    // ---------------------------------------------------------------------------------------------

    // Set of highlighted shifts. Always an instance, only set to the right shifts when at least a
    // single shift has been selected for highlight.
    const highlightedShiftIds =
        !!highlightedShifts ? new Set(highlightedShifts.split(',').map(v => parseInt(v, 10)))
                            : new Set();

    let pendingNotificationCount = 0;
    if (data?.resources) {
        for (const group of data.resources) {
            for (const child of group.children) {
                if (!child.notificationsMuted && (child.unnotifiedChanges ?? 0) > 0)
                    pendingNotificationCount++;
            }
        }
    }

    const handleMarkAllAware = async () => {
        setMarkAllLoading(true);
        const result = await updateVolunteerNotificationState(
            props.event.slug, props.team.slug, { action: 'mark-all-aware' });
        setMarkAllLoading(false);

        if (!result.success) {
            setProcessingError(result.error ?? 'Unable to mark volunteers as aware');
            return;
        }

        setMarkAllOpen(false);
        await mutate();
    };

    // The schedule context contains our local confirmation, as well as the schedule that has been
    // fetched from the server, when the data is ready. On top of that, we provide utility functions
    // for schedule mutations to be shared back with the server.
    const scheduleContext: ScheduleInfo = {
        inclusiveShifts,
        muteNotifications,
        openNotifyDialog: volunteer => setNotifyVolunteer(volunteer),
        processMutation,
        schedule: data,
    };

    const requestsHref =
        `/admin/events/${props.event.slug}/${props.team.slug}/schedule/requests`;

    return (
        <ScheduleContext.Provider value={scheduleContext}>

            <Section icon={ <ScheduleIcon color="primary" /> } title="Schedule"
                     documentation="schedule" limited={props.readOnly}
                     breadcrumbs={[
                         {
                             label: props.event.shortName,
                             href: `/admin/events/${props.event.slug}`,
                         },
                         {
                             label: props.team.title,
                             href: `/admin/events/${props.event.slug}/${props.team.slug}`,
                         },
                         { label: 'Schedule' },
                     ]}
                     headerAction={
                         <Stack direction="row"
                                divider={ <Divider orientation="vertical" flexItem /> }
                                spacing={2} sx={{
                                    alignItems: 'center',
                                    ml: props.readOnly ? 1 : 0,
                                    mr: 1,
                                }}>
                             { (!!isLoading || !!isProcessingChange) &&
                                 <Tooltip title="The schedule is being updated…">
                                     <CircularProgress size={16} sx={{ mr: '2px !important' }} />
                                 </Tooltip> }
                             { ((!isLoading && !isProcessingChange) && !error) &&
                                 <Tooltip title="The schedule is up to date">
                                     <TaskAltIcon fontSize="small" color="success" />
                                 </Tooltip> }
                             { ((!isLoading && !isProcessingChange) && !!error) &&
                                 <Tooltip title={
                                     error?.message || 'The schedule could not be updated'
                                 }>
                                     <ErrorOutlinedIcon fontSize="small" color="error" />
                                 </Tooltip> }
                             <Tooltip title="Allow scheduling other teams' shifts">
                                 <FormControlLabel
                                     control={ <Switch size="small"
                                                       defaultChecked={inclusiveShifts} /> }
                                     label={ <PeopleIcon fontSize="small" /> }
                                     labelPlacement="start"
                                     onChange={handleInclusiveShiftsChange}
                                     slotProps={{ typography: { sx: { display: 'flex',
                                                                      mr: .5 } } }} />
                             </Tooltip>
                             <Tooltip title="Highlight shifts">
                                 <Badge badgeContent={highlightedShiftIds.size} overlap="circular"
                                        color="info">
                                     <IconButton onClick={handleHighlightDialogOpen}>
                                         <PendingActionsIcon fontSize="small" />
                                     </IconButton>
                                 </Badge>
                             </Tooltip>
                             { !!props.shiftOffersEnabled &&
                                 <Tooltip title="Shift offer requests">
                                     <IconButton component={Link} href={requestsHref}>
                                         <SwapHorizIcon fontSize="small" />
                                     </IconButton>
                                 </Tooltip> }
                             { !props.readOnly &&
                                 <Tooltip title="Shift change notifications">
                                     <Badge badgeContent={ muteNotifications ? 0 : pendingNotificationCount }
                                            overlap="circular" color="warning">
                                         <IconButton
                                             onClick={event =>
                                                 setNotifMenuAnchor(event.currentTarget)
                                             }>
                                             { !!muteNotifications &&
                                                 <NotificationsOffOutlinedIcon fontSize="small" /> }
                                             { !muteNotifications &&
                                                 <NotificationsActiveOutlinedIcon fontSize="small" /> }
                                         </IconButton>
                                     </Badge>
                                 </Tooltip> }
                             <ToggleButtonGroup exclusive value={date} size="small"
                                                onChange={handleDateChange}>
                                 { availableDays.map(({ date, label }) =>
                                     <ToggleButton key={date} value={date}>
                                         {label}
                                     </ToggleButton> )}
                             </ToggleButtonGroup>
                         </Stack>
                     }
                     sx={{ marginBottom: '0 !important' }} />

            {props.children}

            { (!!highlightDialogOpen && !!scheduleContext.schedule) &&
                <ScheduleHighlightDialog highlighted={highlightedShifts}
                                         inclusiveShifts={inclusiveShifts}
                                         shifts={scheduleContext.schedule.metadata.shifts}
                                         teams={scheduleContext.schedule.metadata.teams}
                                         onChange={handleUpdateHighlightedShifts}
                                         onClose={handleHighlightDialogClose} /> }

            <NotifyScheduleChangeDialog
                event={{ shortName: props.event.shortName, slug: props.event.slug }}
                team={props.team}
                volunteer={notifyVolunteer}
                onClose={() => setNotifyVolunteer(undefined)}
                onUpdated={() => mutate()} />

            <Menu
                open={!!notifMenuAnchor}
                anchorEl={notifMenuAnchor}
                onClose={() => setNotifMenuAnchor(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{ list: { dense: true } }}>
                <MenuItem sx={{ py: 0.5 }} onClick={handleToggleMuteNotifications}>
                    <ListItemIcon>
                        { !!muteNotifications &&
                            <NotificationsOffOutlinedIcon fontSize="small" /> }
                        { !muteNotifications &&
                            <NotificationsActiveOutlinedIcon fontSize="small" /> }
                    </ListItemIcon>
                    <ListItemText
                        primary="Mute change indicators"
                        secondary="Only hides highlights for you"
                        slotProps={{
                            primary: { variant: 'body2' },
                            secondary: { variant: 'caption' },
                        }} />
                    <Switch size="small" edge="end" checked={muteNotifications} sx={{ ml: 2 }} />
                </MenuItem>
                <Divider sx={{ my: '4px !important' }} />
                <MenuItem
                    sx={{ py: 0.5 }}
                    disabled={pendingNotificationCount === 0}
                    onClick={() => {
                        setNotifMenuAnchor(null);
                        setMarkAllOpen(true);
                    }}>
                    <ListItemIcon>
                        <DoneAllIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                        primary={ pendingNotificationCount > 0
                            ? `Mark all as aware (${pendingNotificationCount})`
                            : 'Mark all as aware' }
                        secondary="Clears pending indicators for everyone"
                        slotProps={{
                            primary: { variant: 'body2' },
                            secondary: { variant: 'caption' },
                        }} />
                </MenuItem>
            </Menu>

            <ResponsiveDialog open={markAllOpen} onClose={() => setMarkAllOpen(false)}
                              title="Mark all volunteers as aware"
                              closeLabel="Cancel"
                              additionalButtons={
                                  <Button size="small" variant="contained" disabled={markAllLoading}
                                          onClick={handleMarkAllAware}>
                                      Mark all aware
                                  </Button>
                              }>
                <Typography variant="body2">
                    This clears all {pendingNotificationCount} pending shift change
                    indicator{pendingNotificationCount === 1 ? '' : 's'} for{' '}
                    {props.team.title} without sending any messages.
                </Typography>
            </ResponsiveDialog>

            <Snackbar autoHideDuration={3000} onClose={doCloseError} open={!!processingError}>
                <Alert severity="error" variant="filled" sx={{ width: '100%' }}>
                    {processingError}
                </Alert>
            </Snackbar>

        </ScheduleContext.Provider>
    );
}
