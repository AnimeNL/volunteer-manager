// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { createContext, useState, useTransition } from 'react';

import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import FormControlLabel from '@mui/material/FormControlLabel';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';

import type { ServerAction } from '@lib/serverAction';

/**
 * The `VisibilityContext` defines whether other teams' shifts should be visible.
 */
export const VisibilityContext = createContext<boolean>(false);

/**
 * Props accepted by the <ShiftTeamVisibilityContext> component.
 */
interface ShiftTeamVisibilityContextProps {
    /**
     * Server Action through which visibility preferences can be updated.
     */
    action: ServerAction<{ visible: boolean }>;

    /**
     * Whether displayed context should be restricted to the current team.
     */
    includeAllTeams?: boolean;
}

/**
 * The <ShiftTeamVisibilityContext> component allows visibility of shifts from the other teams to be
 * toggled. The setting applies to all of this context's children, and will persist between browsing
 * sessions as a user setting.
 */
export function ShiftTeamVisibilityContext(
    props: React.PropsWithChildren<ShiftTeamVisibilityContextProps>)
{
    const [ loading, startTransition ] = useTransition();
    const [ includeAllTeams, setIncludeAllTeams ] = useState<boolean>(!!props.includeAllTeams);

    function handleChange(event: unknown, visible: boolean) {
        setIncludeAllTeams(visible);
        startTransition(async () => {
            await props.action({ visible });
        });
    }

    return (
        <>
            <Paper sx={{ px: 2, py: 1 }}>
                <Stack direction="row" sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                }}>
                    <FormControlLabel control={<Checkbox defaultChecked={props.includeAllTeams} />}
                                      label="Display shifts planned by the other teams"
                                      onChange={handleChange} />
                    { loading && <CircularProgress size={24} /> }
                </Stack>
            </Paper>
            <VisibilityContext.Provider value={includeAllTeams}>
                {props.children}
            </VisibilityContext.Provider>
        </>
    );
}
