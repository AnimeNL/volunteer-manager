// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { parseAsString, useQueryState } from 'nuqs';

import { TextFieldElement, useController } from '@components/proxy/react-hook-form-mui';

import AddIcon from '@mui/icons-material/Add';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { DutyBookTeam } from './dutyBookData';
import type { ResizedPhotoPayload } from '@lib/resizeImageToFullHd';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { TeamFilterChip } from './TeamFilterChip';
import { resizeImageToFullHd } from '@lib/resizeImageToFullHd';

import { kIconBadgeSmBorderRadiusPx, kPillBorderRadius } from '../Constants';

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
 * Props accepted by `<ReportIncidentButton>`.
 */
interface ReportIncidentButtonProps {
    defaultTeamSlug: string;
    eventSlug: string;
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
 * Header CTA trigger (primary pill on desktop, circular `+` button on mobile) and responsive form
 * dialog for reporting a new Duty Book incident.
 */
export function ReportIncidentButton(props: ReportIncidentButtonProps) {
    const { defaultTeamSlug, eventSlug, teams } = props;

    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [ open, setOpen ] = useState(false);
    const [ photos, setPhotos ] = useState<ResizedPhotoPayload[]>([]);
    const [ resizing, setResizing ] = useState(false);
    const [ , setActiveIncidentId ] = useQueryState('incident', parseAsString);
    const [ teamParam, setTeamParam ] = useQueryState('team', parseAsString);

    useEffect(() => {
        return () => {
            if (refreshTimerRef.current)
                clearTimeout(refreshTimerRef.current);
        };
    }, [ /* unmount cleanup */ ]);

    const initialTeamSlug = useMemo(() => {
        if (teamParam && teams.some(team => team.slug === teamParam))
            return teamParam;

        return defaultTeamSlug;
    }, [ defaultTeamSlug, teamParam, teams ]);

    const defaultValues = useMemo<ReportIncidentFormValues>(
        () => ({ incident: '', team: initialTeamSlug }),
        [ initialTeamSlug ]);

    const handleFilesSelected = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = '';
        if (!files.length)
            return;

        const remaining = kMaxPhotos - photos.length;
        if (remaining <= 0)
            return;

        setResizing(true);
        try {
            const resized = await Promise.all(
                files.slice(0, remaining).map(file => resizeImageToFullHd(file)));
            setPhotos(prev => [ ...prev, ...resized ].slice(0, kMaxPhotos));
        } finally {
            setResizing(false);
        }
    }, [ photos.length ]);

    const handleRemovePhoto = useCallback((index: number) => {
        setPhotos(prev => prev.filter((_, i) => i !== index));
    }, []);

    const handleClose = useCallback(() => {
        setOpen(false);
        setPhotos([]);
    }, []);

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
        <>
            <DesktopReportButton
                color="primary"
                onClick={() => setOpen(true)}
                size="small"
                startIcon={ <AddIcon fontSize="small" /> }
                variant="contained">
                Report incident
            </DesktopReportButton>

            <Tooltip title="Report incident">
                <MobileReportButton
                    aria-label="Report incident"
                    onClick={() => setOpen(true)}>
                    <AddIcon fontSize="small" />
                </MobileReportButton>
            </Tooltip>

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

                <Stack spacing={1} useFlexGap>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} useFlexGap>
                        <Button
                            disabled={resizing || photos.length >= kMaxPhotos}
                            onClick={() => fileInputRef.current?.click()}
                            size="small"
                            startIcon={ <AddPhotoAlternateOutlinedIcon fontSize="small" /> }
                            sx={{
                                bgcolor: 'm3.sheet',
                                borderRadius: `${kPillBorderRadius}px`,
                                color: 'text.primary',
                                fontWeight: 500,
                                px: 1.5,
                                textTransform: 'none',
                            }}>
                            { resizing ? 'Resizing…' : `Add photos (${photos.length}/${kMaxPhotos})` }
                        </Button>
                        { photos.length > 0 &&
                            <Typography
                                color="textSecondary"
                                sx={{ fontSize: '0.8125rem' }}
                                variant="body2">
                                Visible to you and team leads by default.
                            </Typography> }
                    </Stack>

                    { photos.length > 0 &&
                        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                            { photos.map((photo, index) => (
                                <Box
                                    key={`${index}-${photo.base64.slice(0, 16)}`}
                                    sx={{
                                        borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                                        height: 64,
                                        overflow: 'hidden',
                                        position: 'relative',
                                        width: 64,
                                    }}>
                                    <Box
                                        alt={`Attachment ${index + 1}`}
                                        component="img"
                                        src={`data:${photo.mimeType};base64,${photo.base64}`}
                                        sx={{
                                            height: '100%',
                                            objectFit: 'cover',
                                            width: '100%',
                                        }} />
                                    <IconButton
                                        aria-label={`Remove photo ${index + 1}`}
                                        onClick={() => handleRemovePhoto(index)}
                                        size="small"
                                        sx={{
                                            bgcolor: 'rgba(0, 0, 0, 0.6)',
                                            color: 'common.white',
                                            p: 0.25,
                                            position: 'absolute',
                                            right: 4,
                                            top: 4,
                                            '&:hover': { bgcolor: 'rgba(0, 0, 0, 0.8)' },
                                        }}>
                                        <CloseIcon sx={{ fontSize: 14 }} />
                                    </IconButton>
                                </Box>
                            )) }
                        </Stack> }
                </Stack>
            </ResponsiveFormDialog>
        </>
    );
}

const DesktopReportButton = styled(Button)(({ theme }) => ({
    display: 'none',
    whiteSpace: 'nowrap',

    [theme.breakpoints.up('md')]: {
        display: 'inline-flex',
    },
}));

const MobileReportButton = styled(IconButton)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.primary.main,
        color: palette.primary.contrastText,

        '&:hover': {
            backgroundColor: palette.primary.main,
            opacity: 0.9,
        },

        [theme.breakpoints.up('md')]: {
            display: 'none',
        },
    };
});
