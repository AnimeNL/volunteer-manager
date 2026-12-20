// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { parseAsString, useQueryState } from 'nuqs';

import { TextFieldElement, useController } from 'react-hook-form-mui';

import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import Button from '@mui/material/Button';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { DutyBookTeam } from './DutyBook';
import type { ResizedPhotoPayload } from '@lib/resizeImageToFullHd';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { TeamFilterChip } from './TeamFilterChip';
import { mixColor } from '../lib/scheduleStyles';
import { resizeImageToFullHd } from '@lib/resizeImageToFullHd';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

import { reportIncident } from './DutyBookActions';

const kMaxPhotos = 4;

/**
 * Delay, in milliseconds, before triggering a second refresh so an asynchronously generated AI
 * summary replaces the pending placeholder automatically.
 */
const kRevealSummaryTimeoutMs = 10_000;

/**
 * Form payload for reporting a new Duty Book incident.
 */
interface ReportIncidentFormValues {
    incident: string;
    team: string;
}

/**
 * Props accepted by `<ReportIncidentDialog>`.
 */
interface ReportIncidentDialogProps {
    defaultTeamSlug: string;
    eventSlug: string;
    onClose: () => void;
    open: boolean;
    teams: readonly DutyBookTeam[];
}

/**
 * Team chip selector bound to the `team` field inside `<ResponsiveFormDialog>`.
 */
function TeamChipField(props: { teams: readonly DutyBookTeam[] }) {
    const { field } = useController<ReportIncidentFormValues, 'team'>({ name: 'team' });

    return (
        <Stack
            aria-label="Team"
            direction="row"
            role="group"
            spacing={0.75}
            sx={{ flexWrap: 'wrap' }}
            useFlexGap>
            { props.teams.map(team => (
                <TeamFilterChip
                    key={team.slug}
                    active={field.value === team.slug}
                    colour={team.colour}
                    label={team.name}
                    onClick={() => field.onChange(team.slug)} />
            )) }
        </Stack>
    );
}

/**
 * Responsive form dialog for reporting a new Duty Book incident with optional photo attachments.
 */
export function ReportIncidentDialog(props: ReportIncidentDialogProps) {
    const { defaultTeamSlug, eventSlug, onClose, open, teams } = props;

    const router = useRouter();
    const cameraInputRef = useRef<HTMLInputElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [ photos, setPhotos ] = useState<ResizedPhotoPayload[]>([]);
    const [ resizing, startResizing ] = useTransition();
    const [ , setActiveIncidentId ] = useQueryState('incident', parseAsString);
    const [ teamParam, setTeamParam ] = useQueryState('team', parseAsString);

    useEffect(() => {
        return () => {
            if (refreshTimerRef.current)
                clearTimeout(refreshTimerRef.current);
        };
    }, [ /* unmount cleanup */ ]);

    const initialTeamSlug = teamParam && teams.some(team => team.slug === teamParam)
        ? teamParam
        : defaultTeamSlug;

    const defaultValues: ReportIncidentFormValues = { incident: '', team: initialTeamSlug };

    function handleFilesSelected(event: React.ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.target.files ?? []);
        event.target.value = '';
        if (!files.length)
            return;

        const remaining = kMaxPhotos - photos.length;
        if (remaining <= 0)
            return;

        startResizing(async () => {
            const outcomes = await Promise.allSettled(
                files.slice(0, remaining).map(file => resizeImageToFullHd(file)));
            const resized = outcomes
                .filter((outcome): outcome is PromiseFulfilledResult<ResizedPhotoPayload> =>
                    outcome.status === 'fulfilled')
                .map(outcome => outcome.value);
            if (resized.length > 0)
                setPhotos(prev => [ ...prev, ...resized ].slice(0, kMaxPhotos));
        });
    }

    const handleRemovePhoto = (index: number) => {
        setPhotos(prev => prev.filter((_, i) => i !== index));
    };

    const handleClose = () => {
        onClose();
        setPhotos([]);
    };

    async function handleSubmit(data: ReportIncidentFormValues) {
        const response = await reportIncident({
            event: eventSlug,
            incident: (data.incident ?? '').trim(),
            photos: photos.length > 0 ? photos : undefined,
            team: data.team || initialTeamSlug,
        });

        if (!response.success)
            return response;

        setPhotos([]);

        if (teamParam && teamParam !== data.team)
            void setTeamParam(null);

        void setActiveIncidentId(`${response.incidentId}`);

        if (refreshTimerRef.current)
            clearTimeout(refreshTimerRef.current);

        refreshTimerRef.current = setTimeout(() => {
            router.refresh();
        }, kRevealSummaryTimeoutMs);

        return { close: true, refresh: true, success: true as const };
    }

    return (
        <ResponsiveFormDialog
            closeLabel="Cancel"
            defaultValues={defaultValues}
            description={
                'Keep it clear and factual so the rest of the team knows what happened, ' +
                'and avoid sharing sensitive personal details.'
            }
            onClose={handleClose}
            onSubmit={handleSubmit}
            open={open}
            submitLabel="Report"
            title="Report an incident">
            { teams.length > 1 && <TeamChipField teams={teams} /> }
            <TextFieldElement
                fullWidth
                minRows={3}
                multiline
                name="incident"
                placeholder="What happened?"
                required
                size="small"
                slotProps={{
                    htmlInput: {
                        'aria-label': 'Incident description',
                    },
                }} />

            <input
                ref={fileInputRef}
                accept="image/*"
                hidden
                multiple
                onChange={handleFilesSelected}
                type="file" />
            <input
                ref={cameraInputRef}
                accept="image/*"
                capture="environment"
                hidden
                onChange={handleFilesSelected}
                type="file" />

            <Stack spacing={1} useFlexGap>
                <Stack
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                    useFlexGap>
                    <AddPhotoButton
                        disabled={resizing || photos.length >= kMaxPhotos}
                        onClick={() => fileInputRef.current?.click()}
                        size="small"
                        startIcon={ <AddPhotoAlternateOutlinedIcon fontSize="small" /> }>
                        { resizing ? 'Resizing…' : `Gallery (${photos.length}/${kMaxPhotos})` }
                    </AddPhotoButton>
                    <AddPhotoButton
                        disabled={resizing || photos.length >= kMaxPhotos}
                        onClick={() => cameraInputRef.current?.click()}
                        size="small"
                        startIcon={ <PhotoCameraOutlinedIcon fontSize="small" /> }>
                        Camera
                    </AddPhotoButton>
                </Stack>

                { photos.length > 0 &&
                    <Typography
                        color="textSecondary"
                        sx={{ fontSize: '0.8125rem' }}
                        variant="body2">
                        Visible to you and team leads by default.
                    </Typography> }

                { photos.length > 0 &&
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                        { photos.map((photo, index) => (
                            <PhotoPreview key={`${index}-${photo.base64.slice(0, 16)}`}>
                                <img
                                    alt={`Attachment ${index + 1}`}
                                    src={`data:${photo.mimeType};base64,${photo.base64}`} />
                                <RemovePhotoButton
                                    aria-label={`Remove photo ${index + 1}`}
                                    onClick={() => handleRemovePhoto(index)}
                                    size="small">
                                    <CloseIcon sx={{ fontSize: 14 }} />
                                </RemovePhotoButton>
                            </PhotoPreview>
                        )) }
                    </Stack> }
            </Stack>
        </ResponsiveFormDialog>
    );
}

const AddPhotoButton = styled(Button)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: palette.m3.sheet,
        color: palette.text.primary,
        fontWeight: 500,
        paddingInline: theme.spacing(1.5),
    };
});

const PhotoPreview = styled('div')({
    borderRadius: kIconBadgeSmBorderRadiusPx,
    height: 64,
    overflow: 'hidden',
    position: 'relative',
    width: 64,
    '& > img': { height: '100%', objectFit: 'cover', width: '100%' },
});

const RemovePhotoButton = styled(IconButton)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.common.black, 60),
        color: palette.common.white,
        padding: theme.spacing(0.25),
        position: 'absolute',
        right: 4,
        top: 4,
        '&:hover': { backgroundColor: mixColor(palette.common.black, 80) },
    };
});
