// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useOptimistic, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Chip from '@mui/material/Chip';
import CloseIcon from '@mui/icons-material/Close';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import Divider from '@mui/material/Divider';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import IconButton from '@mui/material/IconButton';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import MuiLink from '@mui/material/Link';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';

import type { DutyBookIncident } from './DutyBook';
import type { ServerActionResult } from '@lib/serverAction';
import { ActionPillButton } from '../components/ActionPillButton';
import { ExpandableDetailCard } from '../components/ExpandableDetailCard';
import { ExpandableScheduleRow } from '../components/ExpandableScheduleRow';
import { IconBadge } from '../components/IconBadge';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';
import { ScheduleListRow } from '../components/ScheduleList';
import { StatusIcon } from '../components/ScheduleRowPrimitives';
import { TeamDot } from '../components/TeamDot';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

import { updateIncidentVisibility } from './DutyBookActions';

/**
 * Message displayed inside an expanded incident while its AI summary is still being generated.
 */
const kSummaryPendingMessage =
    'We’re still writing a brief summary of this incident, stay tuned…';

/**
 * Matches runs of whitespace when collapsing a pending incident’s text into a single-line excerpt.
 */
const kWhitespaceRegex = /\s+/g;

/**
 * Keyboard-navigable lightbox modal for viewing Duty Book incident photo attachments.
 */
function DutyBookPhotoLightbox(props: {
    activeIndex: number | null;
    onChangeIndex: (index: number | null) => void;
    photos: DutyBookIncident['photos'];
}) {
    const { activeIndex, onChangeIndex, photos } = props;
    const activePhoto = activeIndex !== null ? photos[activeIndex] : undefined;
    const hasMultiple = photos.length > 1;
    const canGoPrevious = activeIndex !== null && activeIndex > 0;
    const canGoNext = activeIndex !== null && activeIndex < photos.length - 1;

    function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
        if (!hasMultiple || activeIndex === null)
            return;

        if (event.key === 'ArrowLeft' && canGoPrevious) {
            event.preventDefault();
            onChangeIndex(activeIndex - 1);
        } else if (event.key === 'ArrowRight' && canGoNext) {
            event.preventDefault();
            onChangeIndex(activeIndex + 1);
        }
    }

    return (
        <Dialog
            maxWidth="md"
            onClose={() => onChangeIndex(null)}
            onKeyDown={handleKeyDown}
            open={!!activePhoto}>
            { !!activePhoto && activeIndex !== null &&
                <DialogContent sx={{ p: 1.5 }}>
                    <Stack spacing={1}>
                        <Stack
                            direction="row"
                            spacing={1}
                            sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                <Typography color="textSecondary" variant="caption">
                                    {activeIndex + 1} / {photos.length}
                                </Typography>
                                { !activePhoto.isPublic &&
                                    <Chip
                                        color="warning"
                                        label="Only visible to you & leads"
                                        variant="tonal" /> }
                            </Stack>
                            <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center' }}>
                                { hasMultiple &&
                                    <>
                                        <IconButton
                                            aria-label="Previous photo"
                                            disabled={!canGoPrevious}
                                            onClick={() => onChangeIndex(activeIndex - 1)}
                                            size="small">
                                            <ChevronLeftIcon fontSize="small" />
                                        </IconButton>
                                        <IconButton
                                            aria-label="Next photo"
                                            disabled={!canGoNext}
                                            onClick={() => onChangeIndex(activeIndex + 1)}
                                            size="small">
                                            <ChevronRightIcon fontSize="small" />
                                        </IconButton>
                                    </> }
                                <IconButton
                                    aria-label="Close photo"
                                    onClick={() => onChangeIndex(null)}
                                    size="small">
                                    <CloseIcon fontSize="small" />
                                </IconButton>
                            </Stack>
                        </Stack>
                        <Box
                            alt={`Incident photo ${activeIndex + 1}`}
                            component="img"
                            src={activePhoto.url}
                            sx={{
                                borderRadius: 1,
                                display: 'block',
                                maxHeight: '75dvh',
                                maxWidth: '100%',
                                objectFit: 'contain',
                            }} />
                    </Stack>
                </DialogContent> }
        </Dialog>
    );
}

/**
 * Renders the lead-only visibility status footer and confirmation dialog for toggling an incident
 * between hidden and visible states.
 */
function DutyBookVisibilityFooter(props: {
    hasPrivatePhotos: boolean;
    hidden: boolean;
    onConfirmShow: () => Promise<ServerActionResult>;
    onHide: () => void;
    pending: boolean;
    teamName: string;
}) {
    const { hasPrivatePhotos, hidden, onConfirmShow, onHide, pending, teamName } = props;
    const [ confirmOpen, setConfirmOpen ] = useState(false);

    return (
        <>
            <Divider sx={{ my: 0.5 }} />
            <Stack
                direction="row"
                spacing={1}
                useFlexGap
                sx={{ alignItems: 'center', justifyContent: 'space-between', pt: 0.25 }}>
                <Stack
                    direction="row"
                    spacing={0.75}
                    sx={{
                        alignItems: 'center',
                        color: hidden ? 'warning.main' : 'text.secondary',
                        minWidth: 0,
                    }}>
                    { hidden &&
                        <VisibilityOffOutlinedIcon sx={{ flexShrink: 0, fontSize: 15 }} /> }
                    { !hidden &&
                        <VisibilityOutlinedIcon sx={{ flexShrink: 0, fontSize: 15 }} /> }
                    <Typography color="inherit" noWrap sx={{ fontWeight: 500 }} variant="caption">
                        { hidden && 'Hidden from volunteers' }
                        { !hidden && 'Visible to volunteers' }
                    </Typography>
                </Stack>
                <ActionPillButton
                    disabled={pending}
                    onClick={hidden ? () => setConfirmOpen(true) : onHide}
                    size="small"
                    tone="secondary">
                    { hidden && 'Show' }
                    { !hidden && 'Hide' }
                </ActionPillButton>
            </Stack>

            <ResponsiveConfirmationDialog
                action={onConfirmShow}
                confirmColor="primary"
                confirmLabel="Show"
                icon={
                    <IconBadge size="sm" tone="warning">
                        <VisibilityOutlinedIcon fontSize="small" />
                    </IconBadge>
                }
                onClose={() => setConfirmOpen(false)}
                open={confirmOpen}
                title="Show incident to volunteers?">
                <Typography color="textSecondary" variant="body2">
                    This will share the full details of this incident with all volunteers
                    in <strong>{teamName}</strong>.
                    { hasPrivatePhotos &&
                        ' Any non-public photos will remain hidden unless changed in admin.' }
                </Typography>
            </ResponsiveConfirmationDialog>
        </>
    );
}

/**
 * Renders the sunken detail card inside an expanded Duty Book row.
 */
function DutyBookIncidentDetails(props: {
    hidden: boolean;
    incident: DutyBookIncident;
    onConfirmShow: () => Promise<ServerActionResult>;
    onHide: () => void;
    pending: boolean;
    showTeam: boolean;
}) {
    const { hidden, incident, onConfirmShow, onHide, pending, showTeam } = props;
    const [ activePhotoIndex, setActivePhotoIndex ] = useState<number | null>(null);

    const header = (
        <>
            { !!incident.authorHref &&
                <MuiLink
                    component={Link}
                    href={incident.authorHref}
                    underline="hover"
                    variant="subtitle2">
                    {incident.authorName}
                </MuiLink> }
            { !incident.authorHref &&
                <Typography variant="subtitle2">
                    {incident.authorName}
                </Typography> }
            { showTeam &&
                <>
                    <Typography color="textDisabled" variant="caption">·</Typography>
                    <Typography color="textSecondary" variant="overline">
                        {incident.teamName}
                    </Typography>
                </> }
            { hidden &&
                <>
                    <Typography color="textDisabled" variant="caption">·</Typography>
                    <Typography color="warning" variant="overline">
                        Hidden
                    </Typography>
                </> }
        </>
    );

    const headerAction = !!incident.adminHref && (
        <Tooltip title="Manage in admin">
            {/* Negative margins are intentional so the 30px IconButton does not inflate the ~19px
                byline row vertically or inset the icon. */}
            <IconButton
                aria-label="Manage incident in admin"
                color="primary"
                component={Link}
                href={incident.adminHref}
                size="small"
                sx={{ flexShrink: 0, mr: -0.75, my: -0.75 }}>
                <EditOutlinedIcon fontSize="small" />
            </IconButton>
        </Tooltip>
    );

    return (
        <ExpandableDetailCard header={header} headerAction={headerAction}>
            { !incident.summary &&
                <Typography
                    color="textSecondary"
                    sx={{ fontStyle: 'italic' }}
                    variant="caption">
                    {kSummaryPendingMessage}
                </Typography> }
            { !!incident.summary &&
                <Typography
                    color="textSecondary"
                    sx={{ display: { xs: 'block', md: 'none' }, fontStyle: 'italic' }}
                    variant="caption">
                    {incident.summary}
                </Typography> }

            <Typography sx={{ pb: 0.5, whiteSpace: 'pre-line' }} variant="body2">
                {incident.text}
            </Typography>

            { incident.photos.length > 0 &&
                <Stack
                    direction="row"
                    spacing={1}
                    sx={{ flexWrap: 'wrap', pb: 0.5, pt: 0.25 }}
                    useFlexGap>
                    { incident.photos.map((photo, index) => (
                        <ButtonBase
                            key={photo.hash}
                            aria-label={`View photo ${index + 1}`}
                            onClick={() => setActivePhotoIndex(index)}
                            sx={{
                                borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                                height: 64,
                                overflow: 'hidden',
                                width: 84,
                            }}>
                            <Box
                                alt={`Incident photo ${index + 1}`}
                                component="img"
                                src={photo.url}
                                sx={{ height: '100%', objectFit: 'cover', width: '100%' }} />
                        </ButtonBase>
                    )) }
                </Stack> }

            { incident.canToggleVisibility &&
                <DutyBookVisibilityFooter
                    hasPrivatePhotos={incident.photos.some(photo => !photo.isPublic)}
                    hidden={hidden}
                    onConfirmShow={onConfirmShow}
                    onHide={onHide}
                    pending={pending}
                    teamName={incident.teamName} /> }

            { incident.isSelf && !incident.adminHref && !incident.canToggleVisibility &&
                <>
                    <Divider sx={{ my: 0.5 }} />
                    <Stack direction="row" spacing={0.75} useFlexGap sx={{
                        alignItems: 'center',
                        color: 'text.secondary',
                    }}>
                        <InfoOutlinedIcon
                            sx={{ color: 'info.main', flexShrink: 0, fontSize: 15 }} />
                        <Typography
                            color="inherit"
                            sx={{ fontStyle: 'italic', lineHeight: 1.2 }}
                            variant="caption">
                            Talk to a team lead if you’d like to make changes.
                        </Typography>
                    </Stack>
                </> }

            <DutyBookPhotoLightbox
                activeIndex={activePhotoIndex}
                onChangeIndex={setActivePhotoIndex}
                photos={incident.photos} />
        </ExpandableDetailCard>
    );
}

/**
 * Props accepted by `<DutyBookIncidentRow>`.
 */
interface DutyBookIncidentRowProps {
    eventSlug: string;
    incident: DutyBookIncident;
    showTeam: boolean;
    visuallyUnread: boolean;
}

/**
 * Renders a single Duty Book incident row, either as a redacted static placeholder or an
 * expandable incident card with full details.
 */
export function DutyBookIncidentRow(props: DutyBookIncidentRowProps) {
    const { eventSlug, incident, showTeam, visuallyUnread } = props;

    const router = useRouter();
    const { showToast } = useScheduleToast();
    const [ hidden, setOptimisticHidden ] = useOptimistic(incident.hidden);
    const [ pending, startTransition ] = useTransition();

    function handleHide() {
        startTransition(async () => {
            setOptimisticHidden(true);

            let response;
            try {
                response = await updateIncidentVisibility({
                    event: eventSlug,
                    hidden: true,
                    id: incident.id,
                });
            } catch {
                showToast({
                    durationMs: 4000,
                    key: `duty-book-visibility-${incident.id}`,
                    message: 'Unable to update incident visibility.',
                    tone: 'error',
                });
                return;
            }

            if (response.success) {
                showToast({
                    durationMs: 2500,
                    key: `duty-book-visibility-${incident.id}`,
                    message: 'Incident hidden from volunteers',
                    tone: 'success',
                });
                router.refresh();
            } else {
                showToast({
                    durationMs: 4000,
                    key: `duty-book-visibility-${incident.id}`,
                    message: response.error ?? 'Unable to update incident visibility.',
                    tone: 'error',
                });
            }
        });
    }

    async function handleConfirmShow(): Promise<ServerActionResult> {
        const response = await updateIncidentVisibility({
            event: eventSlug,
            hidden: false,
            id: incident.id,
        });

        if (response.success) {
            showToast({
                durationMs: 2500,
                key: `duty-book-visibility-${incident.id}`,
                message: 'Incident visible to volunteers',
                tone: 'success',
            });
            return { close: true, refresh: true, success: true };
        }

        return response;
    }

    if (incident.redacted) {
        return (
            <ScheduleListRow
                leading={ <LockOutlinedIcon fontSize="small" sx={{ color: 'text.disabled' }} /> }
                striped
                title={
                    <Box component="span" sx={{ color: 'text.disabled', fontStyle: 'italic' }}>
                        The details of this incident have been hidden
                    </Box>
                }
                trailing={incident.time} />
        );
    }

    const fallbackTitle = !incident.summary && incident.text
        ? incident.text.trim().replace(kWhitespaceRegex, ' ')
        : undefined;

    return (
        <ExpandableScheduleRow
            highlightOnExpand={false}
            leading={ showTeam
                ? <TeamDot colour={incident.teamColour} colourDark={incident.teamColourDark} size={8} />
                : undefined }
            queryValue={`${incident.id}`}
            state={visuallyUnread ? 'active' : 'default'}
            striped={hidden}
            title={
                incident.summary ?? (
                    fallbackTitle
                        ? (
                            <Box component="span" sx={{
                                color: 'text.secondary',
                                fontStyle: 'italic',
                            }}>
                                {fallbackTitle}
                            </Box>
                        )
                        : 'Incident report'
                )
            }
            trailing={incident.time}
            trailingAdornment={
                (hidden || incident.photos.length > 0)
                    ? (
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                            { incident.photos.length > 0 &&
                                <Stack
                                    direction="row"
                                    spacing={0.25}
                                    sx={{ alignItems: 'center', color: 'text.secondary' }}>
                                    <PhotoCameraOutlinedIcon sx={{ fontSize: 15 }} />
                                    <Typography color="inherit" variant="caption">
                                        {incident.photos.length}
                                    </Typography>
                                </Stack> }
                            { hidden &&
                                <StatusIcon
                                    icon={ <VisibilityOffOutlinedIcon fontSize="inherit" /> }
                                    title="Hidden incident"
                                    tone="warning" /> }
                        </Stack>
                    )
                    : undefined
            }>
            <DutyBookIncidentDetails
                hidden={hidden}
                incident={incident}
                onConfirmShow={handleConfirmShow}
                onHide={handleHide}
                pending={pending}
                showTeam={showTeam} />
        </ExpandableScheduleRow>
    );
}
