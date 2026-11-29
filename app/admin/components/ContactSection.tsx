// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Suspense } from 'react';

import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { CommunicationPromptId } from '@lib/ai/PromptFactory';
import { CommunicationIconButton, type CommunicationIconButtonProps } from './CommunicationDialog';

/**
 * Props accepted by the <ContactSection> component.
 */
type ContactSectionProps<T extends CommunicationPromptId = CommunicationPromptId> = {
    /**
     * Custom action element to render on the right side of the bar.
     */
    action?: React.ReactNode;

    /**
     * Name of the person whom to send a communication to. Used for the default message when
     * `children` is omitted.
     */
    name?: string;

    /**
     * Props forwarded to the built-in <CommunicationIconButton>, avoiding the need for callers to
     * import it directly.
     */
    slotProps?: {
        button?: React.PropsWithChildren<CommunicationIconButtonProps<T>>;
    };
};

/**
 * Shared layout component through which contact can be conveniently established with a person.
 */
export function ContactSection<T extends CommunicationPromptId = CommunicationPromptId>(
    props: React.PropsWithChildren<ContactSectionProps<T>>)
{
    const action = props.slotProps?.button
        ? <CommunicationIconButton color="inherit" {...props.slotProps.button as any} />
        : props.action;

    return (
        <Paper sx={{
            backgroundColor: 'backgroundHighlight',
            paddingX: 2,
            paddingY: 1,
        }}>
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Typography variant="body2" sx={{ flexGrow: 1 }}>
                    { props.children ?? (
                        <>
                            You're most welcome to send {props.name} an e-mail—use this action to
                            get started.
                        </>
                    ) }
                </Typography>
                <Divider flexItem orientation="vertical" />
                <Suspense fallback={ <CircularProgress color="inherit" size="24px" /> }>
                    {action}
                </Suspense>
            </Stack>
        </Paper>
    );
}
