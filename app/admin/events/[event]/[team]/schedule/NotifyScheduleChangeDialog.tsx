// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useState } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import type { ReminderDeliveryChannel } from '@lib/reminders/ReminderChannels';
import type { ScheduleChangeKind } from './ScheduleChangeDiffer';
import type { ScheduleNotificationChannel } from './ScheduleChangeNotifier';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { WhatsAppLinkPrompt } from '@app/admin/components/WhatsAppLink';
import { getReminderChannelLabel } from '@lib/reminders/ReminderChannels';

import {
    getVolunteerScheduleChanges, notifyVolunteerScheduleChanges, updateVolunteerNotificationState,
} from './ScheduleNotificationActions';

interface VolunteerScheduleChangeSummary {
    scheduleId: number;
    kind: ScheduleChangeKind;
    shiftName: string;
    summary: string;
    shortSummary: string;
}

interface LoadedNotificationData {
    volunteer: {
        id: number;
        name: string;
        firstName: string;
        hasEmail: boolean;
        hasPhone: boolean;
        reminderChannel?: ReminderDeliveryChannel;
        muted: boolean;
        lastNotified?: string;
    };
    changes: VolunteerScheduleChangeSummary[];
}

type ManualChannel = 'email' | 'whatsapp-manual';

function buildDraftMessage(params: {
    channel: ScheduleNotificationChannel;
    firstName: string;
    teamTitle: string;
    changes: LoadedNotificationData['changes'];
}): { subject?: string; message: string; templateSummary?: string } {
    const { changes, channel, firstName, teamTitle } = params;

    if (channel === 'whatsapp') {
        const summary = changes.length > 0
            ? changes.map(c => c.shortSummary).join('; ')
            : 'Please check the volunteer portal for your latest shifts.';
        const cleaned = summary.replaceAll(/\s+/g, ' ').trim();
        return { message: cleaned, templateSummary: cleaned };
    }

    if (channel === 'sms') {
        if (!changes.length) {
            return {
                message: `Hi ${firstName}, your ${teamTitle} schedule was updated. Check the portal for details.`,
            };
        }

        const list = changes.map(c => c.shortSummary).join('; ');
        return {
            message: `Hi ${firstName}, recent changes were made to your ${teamTitle} schedule: ${list}.`,
        };
    }

    if (channel === 'whatsapp-manual') {
        if (!changes.length) {
            return {
                message: `Hi ${firstName}! A quick update regarding your ${teamTitle} schedule. Please check the volunteer portal for your latest shifts.`,
            };
        }

        const bullets = changes.map(c => `- ${c.shortSummary}`).join('\n');
        return {
            message: [
                `Hi ${firstName}! Recent changes were made to your ${teamTitle} schedule:`,
                '',
                bullets,
                '',
                'Please check the volunteer portal for your full schedule.',
            ].join('\n'),
        };
    }

    const count = changes.length;
    const subject = count > 0
        ? `Update to your ${teamTitle} schedule (${count} change${count === 1 ? '' : 's'})`
        : `Update to your ${teamTitle} schedule`;

    if (!count) {
        return {
            subject,
            message: [
                `Hi ${firstName},`,
                '',
                `We wanted to let you know there was a recent update to your ${teamTitle} schedule. Please check the volunteer portal for your latest shifts.`,
                '',
                `Thanks,\n${teamTitle}`,
            ].join('\n'),
        };
    }

    const bullets = changes.map(c => `- ${c.summary}`).join('\n');
    return {
        subject,
        message: [
            `Hi ${firstName},`,
            '',
            `Recent changes were made to your ${teamTitle} schedule:`,
            '',
            bullets,
            '',
            'Please check the volunteer portal to review your updated shifts and let us know if anything conflicts.',
            '',
            `Thanks,\n${teamTitle}`,
        ].join('\n'),
    };
}

/**
 * Props accepted by the <NotifyScheduleChangeDialog> component.
 */
interface NotifyScheduleChangeDialogProps {
    event: { shortName: string; slug: string };
    team: { slug: string; title: string };
    volunteer?: { id: number; name: string };
    onClose: () => void;
    onUpdated: () => void;
}

/**
 * Dialog allowing leads to review derived shift changes for a volunteer and notify them via
 * their opted-in reminder channel or a manual e-mail / WhatsApp message.
 */
export function NotifyScheduleChangeDialog(props: NotifyScheduleChangeDialogProps) {
    const { event, onClose, onUpdated, team, volunteer } = props;

    const [ loading, setLoading ] = useState<boolean>(false);
    const [ loadError, setLoadError ] = useState<string | undefined>();
    const [ data, setData ] = useState<LoadedNotificationData | undefined>();

    const [ selectedIds, setSelectedIds ] = useState<Set<number>>(new Set());
    const [ manualChannel, setManualChannel ] = useState<ManualChannel>('email');
    const [ subject, setSubject ] = useState<string>('');
    const [ message, setMessage ] = useState<string>('');
    const [ customMode, setCustomMode ] = useState<boolean>(false);
    const [ muted, setMuted ] = useState<boolean>(false);

    const [ submitting, setSubmitting ] = useState<boolean>(false);
    const [ submitError, setSubmitError ] = useState<string | undefined>();
    const [ successMessage, setSuccessMessage ] = useState<string | undefined>();
    const [ whatsAppLink, setWhatsAppLink ] = useState<string | undefined>();

    const volunteerId = volunteer?.id;
    useEffect(() => {
        if (!volunteerId)
            return;

        let cancelled = false;
        setLoading(true);
        setLoadError(undefined);
        setData(undefined);
        setCustomMode(false);
        setSubmitError(undefined);
        setSuccessMessage(undefined);
        setWhatsAppLink(undefined);

        getVolunteerScheduleChanges(event.slug, team.slug, volunteerId).then(result => {
            if (cancelled)
                return;

            setLoading(false);
            if (!result.success || !result.volunteer || !result.changes) {
                setLoadError(result.error ?? 'Unable to load schedule changes.');
                return;
            }

            const loaded: LoadedNotificationData = {
                volunteer: result.volunteer,
                changes: result.changes,
            };

            setData(loaded);
            setMuted(loaded.volunteer.muted);

            const initialChannel: ScheduleNotificationChannel =
                loaded.volunteer.reminderChannel ?? 'email';
            setManualChannel('email');

            const initialIds = new Set(loaded.changes.map(change => change.scheduleId));
            setSelectedIds(initialIds);

            const draft = buildDraftMessage({
                channel: initialChannel,
                firstName: loaded.volunteer.firstName,
                teamTitle: team.title,
                changes: loaded.changes,
            });
            setSubject(draft.subject ?? '');
            setMessage(draft.message);
        }).catch(error => {
            if (!cancelled) {
                setLoading(false);
                setLoadError(error?.message ?? 'Unable to load schedule changes.');
            }
        });

        return () => {
            cancelled = true;
        };
    }, [ event.slug, team.slug, team.title, volunteerId ]);

    if (!volunteer)
        return null;

    const optedInChannel: ReminderDeliveryChannel | undefined = data?.volunteer.reminderChannel;
    const activeChannel: ScheduleNotificationChannel = optedInChannel ?? manualChannel;
    const hasChanges = !!data && data.changes.length > 0;
    const showComposer = !!data && (hasChanges || customMode);

    const refreshDraft = (nextIds: Set<number>, nextChannel: ScheduleNotificationChannel) => {
        if (!data)
            return;

        const selectedChanges = data.changes.filter(change => nextIds.has(change.scheduleId));
        const draft = buildDraftMessage({
            channel: nextChannel,
            firstName: data.volunteer.firstName,
            teamTitle: team.title,
            changes: selectedChanges,
        });
        setSubject(draft.subject ?? '');
        setMessage(draft.message);
    };

    const handleToggleChange = (scheduleId: number) => {
        const nextIds = new Set(selectedIds);
        if (nextIds.has(scheduleId))
            nextIds.delete(scheduleId);
        else
            nextIds.add(scheduleId);

        setSelectedIds(nextIds);
        setSuccessMessage(undefined);
        setWhatsAppLink(undefined);
        refreshDraft(nextIds, activeChannel);
    };

    const handleManualChannelChange = (_event: unknown, nextChannel: ManualChannel | null) => {
        if (!nextChannel)
            return;

        setManualChannel(nextChannel);
        setSubmitError(undefined);
        setSuccessMessage(undefined);
        setWhatsAppLink(undefined);
        refreshDraft(selectedIds, nextChannel);
    };

    const handleMuteToggle = async (_event: unknown, nextMuted: boolean) => {
        if (!data)
            return;

        setMuted(nextMuted);
        const result = await updateVolunteerNotificationState(event.slug, team.slug, {
            action: 'mute',
            userId: data.volunteer.id,
            muted: nextMuted,
        });
        if (!result.success) {
            setMuted(!nextMuted);
            setSubmitError(result.error ?? 'Unable to update mute setting.');
            return;
        }

        onUpdated();
    };

    const handleDismiss = async () => {
        if (!data)
            return;

        setSubmitting(true);
        setSubmitError(undefined);
        const result = await updateVolunteerNotificationState(event.slug, team.slug, {
            action: 'dismiss',
            userId: data.volunteer.id,
        });
        setSubmitting(false);

        if (!result.success) {
            setSubmitError(result.error ?? 'Unable to dismiss pending changes.');
            return;
        }

        onUpdated();
        onClose();
    };

    const handleSend = async () => {
        if (!data)
            return;

        setSubmitting(true);
        setSubmitError(undefined);
        setSuccessMessage(undefined);
        setWhatsAppLink(undefined);

        const result = await notifyVolunteerScheduleChanges(event.slug, team.slug, {
            userId: data.volunteer.id,
            channel: activeChannel,
            subject: activeChannel === 'email' ? subject : undefined,
            message,
            templateSummary: activeChannel === 'whatsapp' ? message : undefined,
        });

        setSubmitting(false);
        if (!result.success) {
            setSubmitError(result.error ?? 'Unable to send notification.');
            return;
        }

        onUpdated();

        if (result.whatsAppLink) {
            setWhatsAppLink(result.whatsAppLink);
            setSuccessMessage(result.fallbackToManualWhatsApp
                ? 'Automated WhatsApp template is not configured; prepared a manual WhatsApp link instead.'
                : 'Message prepared! Click the link below to open WhatsApp.');
        } else if (result.deliveredChannel) {
            const label = getReminderChannelLabel(
                result.deliveredChannel === 'whatsapp-manual'
                    ? 'whatsapp'
                    : result.deliveredChannel);
            setSuccessMessage(`Notification queued via ${label}.`);
        }
    };

    const submitLabel = optedInChannel
        ? `Send via ${getReminderChannelLabel(optedInChannel)}`
        : manualChannel === 'whatsapp-manual'
            ? 'Prepare WhatsApp link'
            : 'Send e-mail';

    return (
        <ResponsiveDialog open onClose={onClose} title={`Notify ${volunteer.name}`}>
            { !!loading &&
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 2 }}>
                    <CircularProgress size={18} />
                    <Typography variant="body2" color="text.secondary">
                        Checking recent schedule changes…
                    </Typography>
                </Stack> }

            { !!loadError &&
                <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert> }

            { !!data &&
                <Stack spacing={2}>
                    { !!optedInChannel &&
                        <Alert severity="info">
                            <strong>Automatic channel: {getReminderChannelLabel(optedInChannel)}</strong>.
                            {' '}This volunteer is opted in to {getReminderChannelLabel(optedInChannel)}{' '}
                            reminders, so updates are sent through that channel.
                        </Alert> }

                    { !optedInChannel &&
                        <Stack spacing={1}>
                            <Typography variant="body2" color="text.secondary">
                                Not opted in to reminders. Choose how to reach out:
                            </Typography>
                            <ToggleButtonGroup
                                exclusive fullWidth size="small"
                                value={manualChannel} onChange={handleManualChannelChange}>
                                <ToggleButton value="email" disabled={!data.volunteer.hasEmail}>
                                    <EmailOutlinedIcon fontSize="small" sx={{ mr: 1 }} />
                                    E-mail
                                </ToggleButton>
                                <ToggleButton value="whatsapp-manual" disabled={!data.volunteer.hasPhone}>
                                    <WhatsAppIcon fontSize="small" sx={{ mr: 1 }} />
                                    WhatsApp (manual)
                                </ToggleButton>
                            </ToggleButtonGroup>
                        </Stack> }

                    { hasChanges &&
                        <Stack spacing={0.5}>
                            <Typography variant="subtitle2">
                                Changes since last notification
                            </Typography>
                            { data.changes.map(change =>
                                <FormControlLabel
                                    key={change.scheduleId}
                                    control={
                                        <Checkbox
                                            size="small"
                                            checked={selectedIds.has(change.scheduleId)}
                                            onChange={() => handleToggleChange(change.scheduleId)} />
                                    }
                                    label={
                                        <Typography variant="body2">{change.summary}</Typography>
                                    } /> ) }
                        </Stack> }

                    { (!hasChanges && !customMode) &&
                        <Alert severity="info" action={
                            <Button size="small" color="inherit" onClick={() => setCustomMode(true)}>
                                Send update anyway
                            </Button>
                        }>
                            No unnotified shift changes since the event started.
                        </Alert> }

                    { !!showComposer &&
                        <Stack spacing={1.5}>
                            { activeChannel === 'email' &&
                                <TextField
                                    label="Subject" size="small" fullWidth
                                    value={subject} onChange={e => setSubject(e.target.value)} /> }
                            <TextField
                                label={ activeChannel === 'whatsapp' ? 'Change summary' : 'Message' }
                                size="small" fullWidth multiline
                                minRows={activeChannel === 'sms' || activeChannel === 'whatsapp' ? 3 : 6}
                                value={message} onChange={e => setMessage(e.target.value)} />
                        </Stack> }

                    { !!submitError &&
                        <Alert severity="error">{submitError}</Alert> }

                    { !!successMessage &&
                        <Alert severity="success">
                            {successMessage}
                            { !!whatsAppLink &&
                                <WhatsAppLinkPrompt href={whatsAppLink} sx={{ mt: 1 }} /> }
                        </Alert> }

                    <Divider />

                    <Stack direction={{ xs: 'column', sm: 'row' }}
                           spacing={1}
                           sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
                        <FormControlLabel
                            control={
                                <Switch size="small" checked={muted} onChange={handleMuteToggle} />
                            }
                            label={
                                <Typography variant="body2" color="text.secondary">
                                    Mute for this event
                                </Typography>
                            } />
                        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                            { (hasChanges && !successMessage) &&
                                <Button size="small" variant="outlined" disabled={submitting}
                                        onClick={handleDismiss}>
                                    Already informed
                                </Button> }
                            { !!showComposer &&
                                <Button size="small" variant="contained"
                                        disabled={submitting || !message.trim()}
                                        onClick={handleSend}>
                                    {submitLabel}
                                </Button> }
                        </Stack>
                    </Stack>
                </Stack> }
        </ResponsiveDialog>
    );
}
