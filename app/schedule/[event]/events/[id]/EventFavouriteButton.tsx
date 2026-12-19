// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import IconButton from '@mui/material/IconButton';
import Snackbar from '@mui/material/Snackbar';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import StarIcon from '@mui/icons-material/Star';
import Tooltip from '@mui/material/Tooltip';

import { updateEventFavourite } from './EventActions';

/**
 * Props accepted by the <EventFavouriteButton> component.
 */
interface EventFavouriteButtonProps {
    activityId: number;
    eventSlug: string;
    initialFavourited: boolean;
}

/**
 * Header action button allowing a volunteer to star or unstar a program event with optimistic
 * feedback and a brief confirmation snackbar.
 */
export function EventFavouriteButton(props: EventFavouriteButtonProps) {
    const router = useRouter();

    const [ optimistic, setOptimistic ] =
        useState<{ forProp: boolean; value: boolean } | undefined>();
    const [ feedback, setFeedback ] = useState<string | undefined>();
    const [ isPending, startTransition ] = useTransition();

    const favourited = optimistic?.forProp === props.initialFavourited
        ? optimistic.value
        : props.initialFavourited;

    function handleToggle() {
        if (isPending)
            return;

        const nextFavourited = !favourited;
        setOptimistic({ forProp: props.initialFavourited, value: nextFavourited });

        startTransition(async () => {
            try {
                const response = await updateEventFavourite(
                    props.eventSlug, props.activityId, nextFavourited);
                if (response.success) {
                    setFeedback(nextFavourited ? 'Added to favourites' : 'Removed from favourites');
                    router.refresh();
                } else {
                    setOptimistic(undefined);
                    setFeedback(response.error ?? 'Unable to update favourite status.');
                }
            } catch {
                setOptimistic(undefined);
                setFeedback('Unable to update favourite status.');
            }
        });
    }

    const label = favourited ? 'Remove from favourites' : 'Add to favourites';

    return (
        <>
            <Tooltip title={label}>
                <IconButton
                    aria-label={label}
                    aria-pressed={favourited}
                    color={favourited ? 'primary' : 'default'}
                    onClick={handleToggle}>
                    { favourited && <StarIcon /> }
                    { !favourited && <StarBorderIcon /> }
                </IconButton>
            </Tooltip>
            <Snackbar
                autoHideDuration={2500}
                message={feedback}
                onClose={() => setFeedback(undefined)}
                open={!!feedback} />
        </>
    );
}
