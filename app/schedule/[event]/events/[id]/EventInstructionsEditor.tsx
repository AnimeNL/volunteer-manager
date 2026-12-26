// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';

import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';

import type { TeamMarkdownField } from '../../components/TeamMarkdownDialog';

import { updateEventShiftInstructionsAction } from './EventInstructionsActions';

const TeamMarkdownDialog = dynamic(
    () => import('../../components/TeamMarkdownDialog').then(m => m.TeamMarkdownDialog),
    { ssr: false },
);

interface EventInstructionsEditorProps {
    eventSlug: string;
    eventTitle: string;
    fields: readonly TeamMarkdownField[];
    hasExistingInstructions: boolean;
}

/**
 * Left-aligned edit button for team-scoped shift instructions.
 */
export function EventInstructionsEditor(props: EventInstructionsEditorProps) {
    const [ hasOpened, setHasOpened ] = useState(false);
    const [ open, setOpen ] = useState(false);
    const actionLabel = props.hasExistingInstructions ? 'Edit instructions' : 'Add instructions';

    return (
        <>
            <Tooltip title={actionLabel}>
                <IconButton
                    aria-label={actionLabel}
                    color="primary"
                    onClick={() => {
                        setHasOpened(true);
                        setOpen(true);
                    }}
                    size="small"
                    sx={{ flexShrink: 0, m: -0.625 }}>
                    <EditOutlinedIcon fontSize="small" />
                </IconButton>
            </Tooltip>
            { hasOpened &&
                <TeamMarkdownDialog
                    description={
                        'Visible to volunteers in this team. Markdown works; leave blank to clear.'
                    }
                    fields={props.fields}
                    onClose={() => setOpen(false)}
                    onSave={changes => updateEventShiftInstructionsAction({
                        event: props.eventSlug,
                        updates: changes.map(({ key, value }) => (
                            { description: value, shiftId: Number(key) })),
                    })}
                    open={open}
                    successToast={{ key: 'event-instructions', message: 'Shift instructions saved' }}
                    title={`Instructions for ${props.eventTitle}`} /> }
        </>
    );
}
