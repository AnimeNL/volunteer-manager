// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';

import type { SxProps, Theme } from '@mui/material/styles';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';

import type { ServerActionResult } from '@lib/serverAction';
import type { TeamMarkdownField } from './TeamMarkdownDialog';

const TeamMarkdownDialog = dynamic(
    () => import('./TeamMarkdownDialog').then(m => m.TeamMarkdownDialog),
    { ssr: false },
);

interface TeamMarkdownEditorProps {
    actionLabel: string;
    buttonSx?: SxProps<Theme>;
    description: string;
    fields: readonly TeamMarkdownField[];
    onSave: (changes: { key: string; value: string }[]) => Promise<ServerActionResult>;
    successToast?: { key?: string; message: string };
    title: string;
}

/**
 * Edit icon trigger that lazily loads `<TeamMarkdownDialog>` when first opened.
 */
export function TeamMarkdownEditor(props: TeamMarkdownEditorProps) {
    const [ hasOpened, setHasOpened ] = useState(false);
    const [ open, setOpen ] = useState(false);

    return (
        <>
            <Tooltip title={props.actionLabel}>
                <IconButton
                    aria-label={props.actionLabel}
                    color="primary"
                    onClick={() => {
                        setHasOpened(true);
                        setOpen(true);
                    }}
                    size="small"
                    sx={props.buttonSx}>
                    <EditOutlinedIcon fontSize="small" />
                </IconButton>
            </Tooltip>
            { hasOpened &&
                <TeamMarkdownDialog
                    description={props.description}
                    fields={props.fields}
                    onClose={() => setOpen(false)}
                    onSave={props.onSave}
                    open={open}
                    successToast={props.successToast}
                    title={props.title} /> }
        </>
    );
}
