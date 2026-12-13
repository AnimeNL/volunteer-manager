// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import IconButton from '@mui/material/IconButton';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { ServerAction } from '@lib/serverAction';
import { ResponsiveDialog } from '@components/ResponsiveDialog';

/**
 * Accepted raster MIME types for uploaded festival maps.
 */
type MapImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

const kAcceptedMimeTypes = new Set<string>([ 'image/jpeg', 'image/png', 'image/webp' ]);
const kMaxRawBytes = 3.5 * 1024 * 1024;

/**
 * Payload submitted to the `changeEventMap` Server Action.
 */
type ChangeEventMapPayload =
    | { imageData: string; mimeType: MapImageMimeType }
    | { imageData: null };

/**
 * Props accepted by the `<ChangeMapQuickAction>` component.
 */
interface ChangeMapQuickActionProps {
    action: ServerAction<ChangeEventMapPayload>;
    mapUrl?: string;
}

/**
 * Allows an administrator to upload, replace, or remove an event's festival base map from the
 * event settings action bar, preserving the image's native aspect ratio.
 */
export function ChangeMapQuickAction(props: ChangeMapQuickActionProps) {
    const router = useRouter();

    const [ open, setOpen ] = useState(false);
    const [ selectedFile, setSelectedFile ] = useState<File | undefined>();
    const [ previewUrl, setPreviewUrl ] = useState<string | undefined>();
    const [ error, setError ] = useState<string | undefined>();
    const [ saving, setSaving ] = useState(false);

    useEffect(() => {
        if (!selectedFile) {
            setPreviewUrl(undefined);
            return;
        }

        const url = URL.createObjectURL(selectedFile);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [ selectedFile ]);

    const handleClose = useCallback(() => {
        if (saving)
            return;

        setOpen(false);
        setSelectedFile(undefined);
        setError(undefined);
    }, [ saving ]);

    const handleFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file)
            return;

        if (!kAcceptedMimeTypes.has(file.type)) {
            setError('Please select a PNG, JPEG, or WebP image.');
            return;
        }

        if (file.size > kMaxRawBytes) {
            setError('The selected map image must be smaller than 3.5 MB.');
            return;
        }

        setError(undefined);
        setSelectedFile(file);
    }, []);

    const handleUpload = useCallback(async () => {
        if (!selectedFile || saving)
            return;

        setError(undefined);
        setSaving(true);

        try {
            const base64 = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const result = typeof reader.result === 'string' ? reader.result : '';
                    const comma = result.indexOf(',');
                    if (comma >= 0)
                        resolve(result.slice(comma + 1));
                    else
                        reject(new Error('Failed to read image'));
                };
                reader.onerror = () => reject(new Error('Failed to read image'));
                reader.readAsDataURL(selectedFile);
            });

            const response = await props.action({
                imageData: base64,
                mimeType: selectedFile.type as MapImageMimeType,
            });

            if (response.success) {
                setOpen(false);
                setSelectedFile(undefined);
                router.refresh();
            } else {
                setError(response.error ?? 'The festival map could not be uploaded.');
            }
        } catch {
            setError('The festival map could not be uploaded.');
        } finally {
            setSaving(false);
        }
    }, [ props.action, router, saving, selectedFile ]);

    const handleRemove = useCallback(async () => {
        if (saving)
            return;

        setError(undefined);
        setSaving(true);

        try {
            const response = await props.action({ imageData: null });
            if (response.success) {
                setOpen(false);
                setSelectedFile(undefined);
                router.refresh();
            } else {
                setError(response.error ?? 'The festival map could not be removed.');
            }
        } catch {
            setError('The festival map could not be removed.');
        } finally {
            setSaving(false);
        }
    }, [ props.action, router, saving ]);

    const displayedSrc = previewUrl ?? props.mapUrl;

    return (
        <>
            <Button startIcon={ <MapOutlinedIcon /> } size="small" variant="outlined"
                    color="inherit" onClick={() => setOpen(true)}>
                { props.mapUrl ? 'Change map' : 'Upload map' }
            </Button>
            <ResponsiveDialog
                open={open}
                onClose={handleClose}
                maxWidth="lg"
                title="Upload a new map"
                additionalButtons={
                    <>
                        <Button
                            variant="contained"
                            size="small"
                            disabled={!selectedFile}
                            loading={saving}
                            loadingPosition="start"
                            startIcon={ <CloudUploadIcon /> }
                            onClick={handleUpload}>
                            Upload
                        </Button>
                        { !!props.mapUrl &&
                            <Button
                                color="error"
                                size="small"
                                disabled={saving}
                                onClick={handleRemove}>
                                Remove
                            </Button> }
                    </>
                }>
                { !!error && <Alert severity="error">{error}</Alert> }
                { !!displayedSrc &&
                    <Box
                        component="img"
                        src={displayedSrc}
                        alt="Festival map preview"
                        sx={{
                            borderRadius: 1,
                            display: 'block',
                            maxHeight: 420,
                            mx: 'auto',
                            maxWidth: '100%',
                            objectFit: 'contain',
                        }} /> }
                { !displayedSrc &&
                    <Typography variant="body2" color="text.secondary"
                                sx={{ py: 4, textAlign: 'center' }}>
                        No festival map uploaded yet. Choose a PNG, JPEG, or WebP floorplan below.
                    </Typography> }
                <Stack direction="row" spacing={1}
                       sx={{ alignItems: 'center', justifyContent: 'center' }}>
                    <IconButton component="label" aria-label="Choose a map image">
                        <input
                            hidden
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleFileChange} />
                        <PhotoCameraIcon />
                    </IconButton>
                    { !!selectedFile &&
                        <Typography variant="caption" color="text.secondary">
                            {selectedFile.name}
                        </Typography> }
                </Stack>
            </ResponsiveDialog>
        </>
    );
}
