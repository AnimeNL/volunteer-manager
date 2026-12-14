// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useEffect, useState } from 'react';
import { useColorScheme } from '@mui/material/styles';

import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';

import { Timeline as TimelineInternal } from '@AnimeNL/volunteer-manager-timeline';

import type { TimelineEvent, TimelineEventMutation, TimelineProps as TimelineInternalProps }
    from '@AnimeNL/volunteer-manager-timeline';

import '@AnimeNL/volunteer-manager-timeline/dist/volunteer-manager-timeline.css';

/**
 * Re-export the types exposed by the internal implementation.
 */
export type { TimelineEvent, TimelineEventMutation };

/**
 * Props accepted by the <Timeline> event.
 */
type TimelineProps =
    Omit<TimelineInternalProps, 'dataTimezone' | 'onError' | 'temporal' | 'theme'> & {
        /**
         * Subject to identify what this timeline is dealing with. Defaults to "event".
         */
        subject?: string;
    };

/**
 * The <Timeline> component is a generic timeline that supports both mutable and immutable entries,
 * each of which enjoys individual timing. It's a generic component without any specific purpose,
 * whose styling will adjust based on configuration.
 */
export function Timeline(props: TimelineProps) {
    const subject = props.subject ?? 'event';

    const colorScheme = useColorScheme();

    const [ errorOpen, setErrorOpen ] = useState<boolean>(false);
    const [ errorMessage, setErrorMessage ] = useState<string | undefined>();
    const [ mounted, setMounted ] = useState<boolean>(false);

    useEffect(() => setMounted(true), [ /* no dependencies */ ]);

    const handleErrorClose = useCallback(() => setErrorOpen(false), [ /* no dependencies */ ]);
    const handleError = useCallback((action: 'create' | 'update', reason: 'invalid' | 'overlap') =>
    {
        switch (reason) {
            case 'invalid':
                setErrorMessage(`Cannot schedule the ${subject} at that time`);
                break;

            case 'overlap':
                setErrorMessage(`Cannot overlap with another ${subject}`);
                break;

            default:
                setErrorMessage('Something went wrong');
                break;
        }

        setErrorOpen(true);

    }, [ subject ]);

    const theme = colorScheme.mode === 'system' ? colorScheme.systemMode : colorScheme.mode;

    // Only render timelines on the client, once the active colour scheme has resolved. This is
    // meaningful because the calendar component calculates text colour (which yields different
    // results on the server) and otherwise flashes the light theme before switching to dark mode.
    if (!mounted || !theme)
        return null;

    return (
        <>
            <TimelineInternal {...props} dataTimezone="utc" temporal={Temporal}
                              theme={theme} onError={handleError} />
            <Snackbar autoHideDuration={3000} onClose={handleErrorClose} open={errorOpen}>
                <Alert severity="error" variant="filled" sx={{ width: '100%' }}>
                    {errorMessage}
                </Alert>
            </Snackbar>
        </>
    );
}
