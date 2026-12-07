// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import PersonAddOutlinedIcon from '@mui/icons-material/PersonAddOutlined';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';

import {
    type ReminderDeliveryChannel, getReminderChannelLabel, isPhoneReminderChannel,
} from '@lib/reminders/ReminderChannels';

import { kReminderDeliveryChannels } from '@lib/reminders/ReminderChannels';

import {
    type ReminderVolunteerCandidate,
    searchVolunteersForReminders,
    signUpVolunteerForReminders,
} from './SubscriptionActions';

/**
 * Header action button and modal dialog allowing administrators to sign a volunteer up for
 * schedule reminders via Email, SMS, or WhatsApp.
 */
export function ReminderSignUpAction() {
    const router = useRouter();

    const [ open, setOpen ] = useState<boolean>(false);
    const [ query, setQuery ] = useState<string>('');
    const [ options, setOptions ] = useState<ReminderVolunteerCandidate[]>([]);
    const [ loadingOptions, setLoadingOptions ] = useState<boolean>(false);

    const [ selected, setSelected ] = useState<ReminderVolunteerCandidate | null>(null);
    const [ channel, setChannel ] = useState<ReminderDeliveryChannel>('email');
    const [ submitting, setSubmitting ] = useState<boolean>(false);
    const [ error, setError ] = useState<string | undefined>();

    useEffect(() => {
        if (!open)
            return;

        let cancelled = false;
        const timer = setTimeout(async () => {
            setLoadingOptions(true);
            try {
                const result = await searchVolunteersForReminders(query);
                if (!cancelled && result.success && result.candidates)
                    setOptions(result.candidates);
            } finally {
                if (!cancelled)
                    setLoadingOptions(false);
            }
        }, query ? 200 : 0);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [ open, query ]);

    function handleOpen() {
        setSelected(null);
        setChannel('email');
        setQuery('');
        setError(undefined);
        setOpen(true);
    }

    function handleClose() {
        if (!submitting)
            setOpen(false);
    }

    function handleSelectVolunteer(volunteer: ReminderVolunteerCandidate | null) {
        setSelected(volunteer);
        setError(undefined);

        if (volunteer && isPhoneReminderChannel(channel) && !volunteer.phoneNumber &&
                volunteer.emailAddress)
        {
            setChannel('email');
        } else if (volunteer && channel === 'email' && !volunteer.emailAddress &&
                volunteer.phoneNumber)
        {
            setChannel('sms');
        }
    }

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!selected || submitting)
            return;

        setSubmitting(true);
        setError(undefined);
        try {
            const result = await signUpVolunteerForReminders(selected.id, channel);
            if (result.success) {
                setOpen(false);
                router.refresh();
            } else {
                setError(result.error ?? 'Unable to sign up volunteer for reminders.');
            }
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <>
            <Button
                size="small"
                startIcon={ <PersonAddOutlinedIcon fontSize="small" /> }
                variant="outlined"
                onClick={handleOpen}>
                Sign up volunteer
            </Button>

            <Dialog open={open} onClose={handleClose} fullWidth maxWidth="xs">
                <form onSubmit={handleSubmit}>
                    <DialogTitle>Sign up volunteer for reminders</DialogTitle>
                    <DialogContent>
                        <Stack spacing={2} sx={{ pt: 1 }}>
                            <Autocomplete
                                filterOptions={x => x}
                                getOptionLabel={option => option.name}
                                isOptionEqualToValue={(a, b) => a.id === b.id}
                                loading={loadingOptions}
                                options={options}
                                value={selected}
                                onChange={(_event, value) => handleSelectVolunteer(value)}
                                onInputChange={(_event, value) => setQuery(value)}
                                renderInput={params => (
                                    <TextField
                                        {...params}
                                        autoFocus
                                        label="Volunteer"
                                        placeholder="Search by name…"
                                        required
                                        size="small" />
                                )} />

                            <TextField
                                select
                                fullWidth
                                label="Delivery channel"
                                size="small"
                                value={channel}
                                onChange={event =>
                                    setChannel(event.target.value as ReminderDeliveryChannel)}>
                                { kReminderDeliveryChannels.map(option => {
                                    const usesPhone = isPhoneReminderChannel(option);
                                    const contact = usesPhone
                                        ? selected?.phoneNumber
                                        : selected?.emailAddress;
                                    const missingLabel = usesPhone
                                        ? 'no phone number'
                                        : 'no e-mail address';
                                    const detail = contact
                                        ? ` (${contact})`
                                        : (selected ? ` (${missingLabel})` : '');

                                    return (
                                        <MenuItem
                                            disabled={!!selected && !contact}
                                            key={option}
                                            value={option}>
                                            {getReminderChannelLabel(option)}{detail}
                                        </MenuItem>
                                    );
                                }) }
                            </TextField>

                            { !!error && <Alert severity="error">{error}</Alert> }
                        </Stack>
                    </DialogContent>
                    <DialogActions sx={{ px: 3, pb: 2 }}>
                        <Button disabled={submitting} onClick={handleClose}>
                            Cancel
                        </Button>
                        <Button
                            disabled={!selected || submitting}
                            type="submit"
                            variant="contained">
                            Sign up
                        </Button>
                    </DialogActions>
                </form>
            </Dialog>
        </>
    );
}
