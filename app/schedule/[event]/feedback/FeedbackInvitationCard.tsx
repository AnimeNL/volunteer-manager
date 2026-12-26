// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import { parseAsString, useQueryState } from 'nuqs';

import { TextFieldElement } from 'react-hook-form-mui';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ChatBubbleOutlineOutlinedIcon from '@mui/icons-material/ChatBubbleOutlineOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { submitFeedback } from './FeedbackActions';

/**
 * Form payload for submitting volunteer feedback.
 */
interface SubmitFeedbackFormValues {
    feedback: string;
}

/**
 * Default values for the feedback submission form.
 */
const kDefaultFormValues: SubmitFeedbackFormValues = {
    feedback: '',
};

/**
 * Props accepted by `<FeedbackInvitationCard>`.
 */
interface FeedbackInvitationCardProps {
    eventSlug: string;
}

/**
 * Warm Material Design 3 tonal invitation banner with a clear primary pill CTA that opens the
 * shared `<ResponsiveFormDialog>` for submitting volunteer feedback.
 */
export function FeedbackInvitationCard(props: FeedbackInvitationCardProps) {
    const { eventSlug } = props;

    const { showToast } = useScheduleToast();
    const [ open, setOpen ] = useState(false);
    const [ , setActiveFeedbackId ] = useQueryState('feedback', parseAsString);

    async function handleSubmit(data: SubmitFeedbackFormValues) {
        const response = await submitFeedback({
            event: eventSlug,
            feedback: (data.feedback ?? '').trim(),
        });

        if (!response.success)
            return response;

        showToast({
            durationMs: 2500,
            key: 'feedback-submit',
            message: 'Feedback sent, thank you!',
            tone: 'success',
        });

        void setActiveFeedbackId(`${response.feedbackId}`);
        return { close: true, refresh: true, success: true as const };
    }

    return (
        <>
            <InvitationSurface
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                useFlexGap>
                <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                    <Typography color="inherit" variant="subtitle1">
                        Got something to share?
                    </Typography>
                    <Typography color="inherit" sx={{ mt: 0.25, opacity: 0.88 }} variant="body2">
                        We read every note and reply personally.
                    </Typography>
                </Box>
                <ShareButton
                    color="primary"
                    onClick={() => setOpen(true)}
                    size="small"
                    startIcon={ <ChatBubbleOutlineOutlinedIcon fontSize="small" /> }
                    variant="contained">
                    Share feedback
                </ShareButton>
            </InvitationSurface>

            <ResponsiveFormDialog
                closeLabel="Cancel"
                defaultValues={kDefaultFormValues}
                description={
                    'Compliments, ideas, or things that made you raise an eyebrow about ' +
                    'AnimeCon, your shifts, or this portal. We read every single one.'
                }
                onClose={() => setOpen(false)}
                onSubmit={handleSubmit}
                open={open}
                submitLabel="Send feedback"
                title="Share your feedback">
                <TextFieldElement
                    fullWidth
                    minRows={3}
                    multiline
                    name="feedback"
                    placeholder="What’s on your mind?"
                    required
                    size="small"
                    slotProps={{
                        htmlInput: {
                            'aria-label': 'Feedback',
                        },
                    }} />
            </ResponsiveFormDialog>
        </>
    );
}

const InvitationSurface = styled(Stack)(({ theme }) => {
    const tone = (theme.vars || theme).palette.m3.tileAccentA;

    return {
        alignItems: 'stretch',
        backgroundColor: tone.background,
        borderRadius: theme.shape.borderRadius,
        color: tone.text,
        justifyContent: 'space-between',
        padding: theme.spacing(2),

        [theme.breakpoints.up('sm')]: {
            alignItems: 'center',
        },
    };
});

const ShareButton = styled(Button)(({ theme }) => ({
    flexShrink: 0,
    paddingLeft: theme.spacing(2),
    paddingRight: theme.spacing(2),
    whiteSpace: 'nowrap',
}));
