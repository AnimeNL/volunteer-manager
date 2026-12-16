// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import dynamic from 'next/dynamic';
import { useCallback, useState } from 'react';

import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';

const EventInstructionsDialog = dynamic(
    () => import('./EventInstructionsDialog').then(m => m.EventInstructionsDialog),
    { ssr: false },
);

/**
 * Shift-level instructions entry resolved for an event activity and team.
 */
export interface EventShiftInstruction {
    canEdit: boolean;
    description?: string;
    shiftId: number;
    shiftName: string;
    teamColour?: string;
    teamId: number;
    teamName: string;
}

/**
 * Props accepted by the `<EventInstructionsEditor>` component.
 */
interface EventInstructionsEditorProps {
    editableInstructions: readonly EventShiftInstruction[];
    eventSlug: string;
    eventTitle: string;
    hasExistingInstructions: boolean;
    showShiftNames: boolean;
}

/**
 * Left-aligned edit icon button that lazily loads `<EventInstructionsDialog>` when first opened.
 */
export function EventInstructionsEditor(props: EventInstructionsEditorProps) {
    const [ hasOpened, setHasOpened ] = useState(false);
    const [ open, setOpen ] = useState(false);

    const handleOpen = useCallback(() => {
        setHasOpened(true);
        setOpen(true);
    }, []);

    const handleClose = useCallback(() => {
        setOpen(false);
    }, []);

    const actionLabel = props.hasExistingInstructions ? 'Edit instructions' : 'Add instructions';

    return (
        <>
            <Tooltip title={actionLabel}>
                <IconButton
                    aria-label={actionLabel}
                    color="primary"
                    onClick={handleOpen}
                    size="small"
                    sx={{ flexShrink: 0, m: -0.625 }}>
                    <EditOutlinedIcon fontSize="small" />
                </IconButton>
            </Tooltip>
            { hasOpened &&
                <EventInstructionsDialog
                    editableInstructions={props.editableInstructions}
                    eventSlug={props.eventSlug}
                    eventTitle={props.eventTitle}
                    onClose={handleClose}
                    open={open}
                    showShiftNames={props.showShiftNames} /> }
        </>
    );
}
