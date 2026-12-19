// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type React from 'react';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { ServerAction } from '@lib/serverAction';
import { ResponsiveDialog } from '@components/ResponsiveDialog';

const kAcceptedMimeTypes = [ 'image/jpeg', 'image/png', 'image/webp' ] as const;
const kMaxRawBytes = 3.5 * 1024 * 1024;

type MapImageMimeType = (typeof kAcceptedMimeTypes)[number];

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

function readFileAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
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
        reader.readAsDataURL(file);
    });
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
    const [ pendingAction, setPendingAction ] = useState<'remove' | 'upload' | undefined>();

    const busy = pendingAction !== undefined;

    useEffect(() => {
        if (!selectedFile) {
            setPreviewUrl(undefined);
            return;
        }

        const url = URL.createObjectURL(selectedFile);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [ selectedFile ]);

    function handleClose() {
        if (busy)
            return;

        setOpen(false);
        setSelectedFile(undefined);
        setError(undefined);
    }

    function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file)
            return;

        if (!kAcceptedMimeTypes.includes(file.type as MapImageMimeType)) {
            setError('Please select a PNG, JPEG, or WebP image.');
            return;
        }

        if (file.size > kMaxRawBytes) {
            setError('The selected map image must be smaller than 3.5 MB.');
            return;
        }

        setError(undefined);
        setSelectedFile(file);
    }

    async function submitMap(
        action: 'remove' | 'upload',
        createPayload: () => Promise<ChangeEventMapPayload>,
        fallbackError: string)
    {
        if (busy)
            return;

        setError(undefined);
        setPendingAction(action);

        let response;
        try {
            response = await props.action(await createPayload());
        } catch {
            setError(fallbackError);
            setPendingAction(undefined);
            return;
        }

        if (response.success) {
            setOpen(false);
            setSelectedFile(undefined);
            router.refresh();
        } else {
            setError(response.error ?? fallbackError);
        }

        setPendingAction(undefined);
    }

    const displayedSrc = previewUrl ?? props.mapUrl;
    const triggerLabel = props.mapUrl ? 'Change map' : 'Upload map';

    return (
        <>
            <Button startIcon={ <MapOutlinedIcon /> } size="small" variant="outlined"
                    color="inherit" onClick={() => setOpen(true)}>
                {triggerLabel}
            </Button>
            <ResponsiveDialog
                open={open} onClose={handleClose} maxWidth="lg" title="Upload a new map"
                additionalButtons={
                    <>
                        <Button variant="contained" size="small"
                                disabled={!selectedFile || pendingAction === 'remove'}
                                loading={pendingAction === 'upload'} loadingPosition="start"
                                startIcon={ <CloudUploadIcon /> }
                                onClick={() => selectedFile && void submitMap(
                                    'upload',
                                    async () => ({
                                        imageData: await readFileAsBase64(selectedFile),
                                        mimeType: selectedFile.type as MapImageMimeType,
                                    }),
                                    'The festival map could not be uploaded.')}>
                            Upload
                        </Button>
                        { !!props.mapUrl &&
                            <Button color="error" size="small"
                                    disabled={pendingAction === 'upload'}
                                    loading={pendingAction === 'remove'}
                                    onClick={() => void submitMap(
                                        'remove',
                                        async () => ({ imageData: null }),
                                        'The festival map could not be removed.')}>
                                Remove
                            </Button> }
                    </>
                }>
                { !!error && <Alert severity="error">{error}</Alert> }
                { !!displayedSrc &&
                    <Box component="img" src={displayedSrc} alt="Festival map preview" sx={{
                        borderRadius: 1,
                        display: 'block',
                        maxHeight: 420,
                        maxWidth: '100%',
                        mx: 'auto',
                        objectFit: 'contain',
                    }} /> }
                { !displayedSrc &&
                    <Typography variant="body2" color="text.secondary"
                                sx={{ py: 4, textAlign: 'center' }}>
                        No festival map uploaded yet. Choose a PNG, JPEG, or WebP floorplan below.
                    </Typography> }
                <Stack direction="row" spacing={1.5}
                       sx={{ alignItems: 'center', justifyContent: 'center' }}>
                    <Button component="label" variant="outlined" size="small" disabled={busy}
                            startIcon={ <PhotoCameraIcon /> }>
                        Choose image
                        <input hidden type="file" accept={kAcceptedMimeTypes.join(',')}
                               onChange={handleFileChange} />
                    </Button>
                    { !!selectedFile &&
                        <Typography variant="caption" color="text.secondary">
                            {selectedFile.name}
                        </Typography> }
                </Stack>
            </ResponsiveDialog>
        </>
    );
}
