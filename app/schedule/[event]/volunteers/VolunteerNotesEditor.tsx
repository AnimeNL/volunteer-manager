// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import dynamic from 'next/dynamic';
import { useCallback, useState } from 'react';

import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';

import type { VolunteerTeamNote } from './VolunteerDirectory';

const VolunteerNotesDialog = dynamic(
    () => import('./VolunteerNotesDialog').then(m => m.VolunteerNotesDialog),
    { ssr: false },
);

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
 * Card-level edit icon button that lazily loads `<VolunteerNotesDialog>` when first opened.
 */
export function VolunteerNotesEditor(props: VolunteerNotesEditorProps) {
    const [ hasOpened, setHasOpened ] = useState(false);
    const [ open, setOpen ] = useState(false);

    const handleOpen = useCallback(() => {
        setHasOpened(true);
        setOpen(true);
    }, []);

    const handleClose = useCallback(() => {
        setOpen(false);
    }, []);

    const actionLabel = props.hasExistingNotes ? 'Edit notes' : 'Add notes';

    return (
        <>
            <Tooltip title={actionLabel}>
                <IconButton
                    aria-label={actionLabel}
                    color="primary"
                    onClick={handleOpen}
                    size="small"
                    sx={{ flexShrink: 0, mr: -0.5 }}>
                    <EditOutlinedIcon fontSize="small" />
                </IconButton>
            </Tooltip>
            { hasOpened &&
                <VolunteerNotesDialog
                    editableNotes={props.editableNotes}
                    eventSlug={props.eventSlug}
                    onClose={handleClose}
                    open={open}
                    userId={props.userId}
                    volunteerName={props.volunteerName} /> }
        </>
    );
}
