// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import IconButton from '@mui/material/IconButton';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import StarIcon from '@mui/icons-material/Star';
import Tooltip from '@mui/material/Tooltip';

import { useScheduleAction } from '../../lib/useScheduleAction';

import { updateEventFavourite } from './EventActions';

/** Props accepted by the `<EventFavouriteButton>` component. */
interface EventFavouriteButtonProps {
    activityId: number;
    eventSlug: string;
    initialFavourited: boolean;
}

/**
 * Header action button allowing a volunteer to favourite or unfavourite a programme event with
 * optimistic feedback and a brief confirmation snackbar.
 */
export function EventFavouriteButton(props: EventFavouriteButtonProps) {
    const { activityId, eventSlug, initialFavourited } = props;
    const [ optimistic, setOptimistic ] =
        useState<{ forProp: boolean; value: boolean } | undefined>();
    const { pending: isPending, run } = useScheduleAction();

    const favourited = optimistic?.forProp === initialFavourited
        ? optimistic.value
        : initialFavourited;

    function handleToggle() {
        const nextFavourited = !favourited;
        run(() => updateEventFavourite(eventSlug, activityId, nextFavourited), {
            errorMessage: 'Unable to update favourite status.',
            guardPending: true,
            onError: () => setOptimistic(undefined),
            onStart: () => setOptimistic({ forProp: initialFavourited, value: nextFavourited }),
            refresh: true,
            successMessage: nextFavourited ? 'Added to favourites' : 'Removed from favourites',
            toastKey: `event-favourite-${activityId}`,
        });
    }

    const label = favourited ? 'Remove from favourites' : 'Add to favourites';

    return (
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
    );
}
