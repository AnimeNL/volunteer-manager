// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import type { Theme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Drawer from '@mui/material/Drawer';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';

import type { VolunteerTeamNote } from '../lib/data/volunteerData';
import { Alert } from '../components/Alert';
import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

import { updateVolunteerNotesAction } from './VolunteerNotesActions';

/**
 * Props accepted by the `<VolunteerNotesEditor>` component.
 */
interface VolunteerNotesEditorProps {
    editableNotes: readonly VolunteerTeamNote[];
    eventSlug: string;
    hasExistingNotes: boolean;
    userId: number;
    volunteerName: string;
}

/**
 * Builds an initial `teamSlug -> notes` map from the volunteer's editable team entries.
 */
function buildInitialValues(editableNotes: readonly VolunteerTeamNote[]): Record<string, string> {
    const initial: Record<string, string> = {};
    for (const entry of editableNotes)
        initial[entry.teamSlug] = entry.notes ?? '';

    return initial;
}

/**
 * Renders the per-team multiline Markdown inputs and inline error banner shared by the desktop
 * `<Dialog>` and mobile `<Drawer>`.
 */
function NotesFormFields(props: {
    editableNotes: readonly VolunteerTeamNote[];
    error?: string;
    onChange: (teamSlug: string, value: string) => void;
    saving: boolean;
    values: Record<string, string>;
}) {
    const { editableNotes, error, onChange, saving, values } = props;
    const minRows = editableNotes.length === 1 ? 4 : 2;

    return (
        <Stack spacing={2}>
            <Typography color="textSecondary" variant="body2">
                Markdown is supported. Leave blank to clear.
            </Typography>
            { editableNotes.map(entry => (
                <Stack key={entry.teamId} spacing={0.75}>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                        <Box
                            component="span"
                            sx={{
                                bgcolor: entry.teamColour,
                                borderRadius: '50%',
                                flexShrink: 0,
                                height: 8,
                                width: 8,
                            }} />
                        <Typography color="textSecondary" sx={{ lineHeight: 1.4 }} variant="overline">
                            {entry.teamName}
                        </Typography>
                    </Stack>
                    <TextField
                        disabled={saving}
                        fullWidth
                        minRows={minRows}
                        multiline
                        onChange={event => onChange(entry.teamSlug, event.target.value)}
                        placeholder={`Notes for ${entry.teamName}…`}
                        size="small"
                        value={values[entry.teamSlug] ?? ''} />
                </Stack>
            )) }
            <Collapse in={!!error}>
                <Alert severity="error">
                    {error}
                </Alert>
            </Collapse>
        </Stack>
    );
}

/**
 * Card-level Edit/Add pill and responsive volunteer notes editor — renders a centered `<Dialog>`
 * on desktop (`md+`) and a bottom `<Drawer>` on mobile (`xs–sm`).
 */
export function VolunteerNotesEditor(props: VolunteerNotesEditorProps) {
    const { editableNotes, eventSlug, hasExistingNotes, userId, volunteerName } = props;

    const router = useRouter();
    const isMobile = useMediaQuery(
        (theme: Theme) => theme.breakpoints.down('md'), { noSsr: true });

    const lastNotesRef = useRef(editableNotes);
    const [ error, setError ] = useState<string | undefined>();
    const [ open, setOpen ] = useState(false);
    const [ savedOverrides, setSavedOverrides ] = useState<Record<string, string> | undefined>();
    const [ saving, setSaving ] = useState(false);
    const [ values, setValues ] = useState<Record<string, string>>(
        () => buildInitialValues(editableNotes));

    useEffect(() => {
        if (lastNotesRef.current !== editableNotes) {
            lastNotesRef.current = editableNotes;
            setSavedOverrides(undefined);
        }
    }, [ editableNotes ]);

    const handleOpen = useCallback(() => {
        setError(undefined);
        setValues(savedOverrides ?? buildInitialValues(editableNotes));
        setOpen(true);
    }, [ editableNotes, savedOverrides ]);

    const handleClose = useCallback(() => {
        if (saving)
            return;

        setOpen(false);
    }, [ saving ]);

    const handleFieldChange = useCallback((teamSlug: string, value: string) => {
        setValues(previous => ({ ...previous, [teamSlug]: value }));
    }, []);

    const handleSave = useCallback(async () => {
        setError(undefined);
        setSaving(true);

        try {
            const response = await updateVolunteerNotesAction({
                event: eventSlug,
                updates: editableNotes.map(entry => ({
                    notes: values[entry.teamSlug] ?? '',
                    team: entry.teamSlug,
                })),
                userId,
            });

            if (response.success) {
                const normalizedOverrides: Record<string, string> = {};
                for (const entry of editableNotes)
                    normalizedOverrides[entry.teamSlug] = (values[entry.teamSlug] ?? '').trim();

                setSavedOverrides(normalizedOverrides);
                setOpen(false);
                router.refresh();
                return;
            }

            setError(response.error ?? 'The notes could not be saved. Please try again.');

        } catch (caughtError) {
            console.error('Unable to update volunteer notes:', caughtError);
            setError('The notes could not be saved. Please try again.');
        } finally {
            setSaving(false);
        }
    }, [ editableNotes, eventSlug, router, userId, values ]);

    const formFields = (
        <NotesFormFields
            editableNotes={editableNotes}
            error={error}
            onChange={handleFieldChange}
            saving={saving}
            values={values} />
    );

    const effectiveHasExistingNotes = savedOverrides
        ? Object.values(savedOverrides).some(value => value.length > 0)
        : hasExistingNotes;

    return (
        <>
            <EditPillButton onClick={handleOpen} type="button">
                <EditOutlinedIcon fontSize="inherit" />
                <span>{effectiveHasExistingNotes ? 'Edit' : 'Add'}</span>
            </EditPillButton>

            { !isMobile &&
                <Dialog fullWidth maxWidth="sm" onClose={handleClose} open={open}>
                    <DialogTitle>
                        Notes for {volunteerName}
                    </DialogTitle>
                    <DialogContent>
                        {formFields}
                    </DialogContent>
                    <DialogActions sx={{ px: 3, pb: 2.5 }}>
                        <Button color="inherit" disabled={saving} onClick={handleClose}>
                            Cancel
                        </Button>
                        <Button loading={saving} onClick={handleSave} variant="contained">
                            Save
                        </Button>
                    </DialogActions>
                </Dialog> }

            { isMobile &&
                <Drawer anchor="bottom" onClose={handleClose} open={open}>
                    <Box sx={{
                        p: 2,
                        pb: 'calc(16px + env(safe-area-inset-bottom, 0px))',
                    }}>
                        <Box sx={{
                            bgcolor: 'divider',
                            borderRadius: kPillBorderRadius,
                            height: 4,
                            mb: 1.5,
                            mx: 'auto',
                            width: 36,
                        }} />
                        <Stack spacing={2}>
                            <Typography variant="h6">
                                Notes for {volunteerName}
                            </Typography>
                            {formFields}
                            <Grid container spacing={1.5}>
                                <Grid size={6}>
                                    <Button
                                        color="inherit"
                                        disabled={saving}
                                        fullWidth
                                        onClick={handleClose}
                                        variant="outlined">
                                        Cancel
                                    </Button>
                                </Grid>
                                <Grid size={6}>
                                    <Button
                                        fullWidth
                                        loading={saving}
                                        onClick={handleSave}
                                        variant="contained">
                                        Save
                                    </Button>
                                </Grid>
                            </Grid>
                        </Stack>
                    </Box>
                </Drawer> }
        </>
    );
}

const EditPillButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.primary.main, 14),
        borderRadius: kPillBorderRadius,
        color: palette.primary.main,
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 600,
        gap: theme.spacing(0.5),
        lineHeight: theme.typography.caption.lineHeight,
        padding: theme.spacing(0.25, 1.25),
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),

        '&:hover': {
            backgroundColor: mixColor(palette.primary.main, 22),
        },
    };
});
