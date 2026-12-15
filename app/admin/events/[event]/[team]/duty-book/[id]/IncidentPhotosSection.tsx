// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';

import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';

import type { ServerAction } from '@lib/serverAction';
import { Section } from '@app/admin/components/Section';
import { resizeImageToFullHd } from '@lib/resizeImageToFullHd';

export interface AdminIncidentPhoto {
    id: number;
    isPublic: boolean;
    url: string;
}

interface IncidentPhotosSectionProps {
    canDelete: boolean;
    canUpdate: boolean;
    deleteFn: ServerAction;
    photos: AdminIncidentPhoto[];
    toggleVisibilityFn: ServerAction;
    uploadFn: ServerAction;
}

/**
 * Admin management section for Duty Book photo attachments, allowing leads to preview, upload,
 * delete, and control whether each photo is visible to all team volunteers.
 */
export function IncidentPhotosSection(props: IncidentPhotosSectionProps) {
    const { canDelete, canUpdate, deleteFn, photos, toggleVisibilityFn, uploadFn } = props;

    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const [ activePhoto, setActivePhoto ] = useState<AdminIncidentPhoto | undefined>();
    const [ busyId, setBusyId ] = useState<number | null>(null);
    const [ error, setError ] = useState<string | undefined>();
    const [ uploading, setUploading ] = useState(false);

    const handleUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file)
            return;

        setError(undefined);
        setUploading(true);
        try {
            const resized = await resizeImageToFullHd(file);
            const response = await uploadFn(resized);
            if (!response.success)
                setError(response.error ?? 'Unable to upload photo.');
            else
                router.refresh();
        } finally {
            setUploading(false);
        }
    }, [ router, uploadFn ]);

    const handleToggleVisibility = useCallback(async (photo: AdminIncidentPhoto) => {
        setError(undefined);
        setBusyId(photo.id);
        try {
            const response = await toggleVisibilityFn({
                attachmentId: photo.id,
                public: !photo.isPublic,
            });
            if (!response.success)
                setError(response.error ?? 'Unable to update photo visibility.');
            else
                router.refresh();
        } finally {
            setBusyId(null);
        }
    }, [ router, toggleVisibilityFn ]);

    const handleDelete = useCallback(async (photo: AdminIncidentPhoto) => {
        setError(undefined);
        setBusyId(photo.id);
        try {
            const response = await deleteFn({ attachmentId: photo.id });
            if (!response.success)
                setError(response.error ?? 'Unable to delete photo.');
            else
                router.refresh();
        } finally {
            setBusyId(null);
        }
    }, [ deleteFn, router ]);

    const headerAction = canUpdate ? (
        <>
            <input
                ref={fileInputRef}
                accept="image/*"
                hidden
                onChange={handleUpload}
                type="file" />
            <Button
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                size="small"
                startIcon={ <AddPhotoAlternateOutlinedIcon fontSize="small" /> }
                variant="outlined">
                { uploading ? 'Uploading…' : 'Upload photo' }
            </Button>
        </>
    ) : undefined;

    return (
        <Section headerAction={headerAction} subtitle={`${photos.length}`} title="Photos">
            { !!error &&
                <Alert onClose={() => setError(undefined)} severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert> }

            { !photos.length &&
                <Typography color="textSecondary" variant="body2">
                    No photos have been attached to this incident.
                </Typography> }

            { photos.length > 0 &&
                <Grid container spacing={2}>
                    { photos.map(photo => (
                        <Grid key={photo.id} size={{ xs: 12, sm: 6, md: 4 }}>
                            <Card variant="outlined">
                                <ButtonBase
                                    onClick={() => setActivePhoto(photo)}
                                    sx={{ display: 'block', width: '100%' }}>
                                    <Box
                                        alt="Incident photo"
                                        component="img"
                                        src={photo.url}
                                        sx={{
                                            display: 'block',
                                            height: 180,
                                            objectFit: 'cover',
                                            width: '100%',
                                        }} />
                                </ButtonBase>
                                <CardActions sx={{ justifyContent: 'space-between', px: 1.5 }}>
                                    <FormControlLabel
                                        control={
                                            <Switch
                                                checked={photo.isPublic}
                                                disabled={!canUpdate || busyId === photo.id}
                                                onChange={() => handleToggleVisibility(photo)}
                                                size="small" />
                                        }
                                        label={
                                            <Typography variant="body2">
                                                Visible to all volunteers
                                            </Typography>
                                        }
                                        sx={{ ml: 0 }} />
                                    { !!canDelete &&
                                        <Tooltip title="Delete photo">
                                            <IconButton
                                                aria-label="Delete photo"
                                                color="error"
                                                disabled={busyId === photo.id}
                                                onClick={() => handleDelete(photo)}
                                                size="small">
                                                <DeleteOutlinedIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip> }
                                </CardActions>
                            </Card>
                        </Grid>
                    )) }
                </Grid> }

            <Dialog maxWidth="md" onClose={() => setActivePhoto(undefined)} open={!!activePhoto}>
                { !!activePhoto &&
                    <DialogContent sx={{ p: 1.5 }}>
                        <Stack spacing={1}>
                            <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                                <IconButton
                                    aria-label="Close photo"
                                    onClick={() => setActivePhoto(undefined)}
                                    size="small">
                                    <CloseIcon fontSize="small" />
                                </IconButton>
                            </Stack>
                            <Box
                                alt="Incident photo"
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
        </Section>
    );
}
