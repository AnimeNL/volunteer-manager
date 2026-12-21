// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';

import AddIcon from '@mui/icons-material/Add';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';

import type { DutyBookTeam } from './DutyBook';

const ReportIncidentDialog = dynamic(
    () => import('./ReportIncidentDialog').then(m => m.ReportIncidentDialog),
    { ssr: false },
);

/**
 * Props accepted by `<ReportIncidentButton>`.
 */
interface ReportIncidentButtonProps {
    defaultTeamSlug: string;
    eventSlug: string;
    teams: readonly DutyBookTeam[];
}

/**
 * Header CTA trigger (primary pill on desktop, circular `+` button on mobile) that lazily loads
 * the `<ReportIncidentDialog>` when first opened.
 */
export function ReportIncidentButton(props: ReportIncidentButtonProps) {
    const [ hasOpened, setHasOpened ] = useState(false);
    const [ open, setOpen ] = useState(false);

    const handleOpen = () => {
        setHasOpened(true);
        setOpen(true);
    };

    const handleClose = () => {
        setOpen(false);
    };

    return (
        <>
            <Button
                color="primary"
                onClick={handleOpen}
                size="small"
                startIcon={ <AddIcon fontSize="small" /> }
                sx={{ display: { xs: 'none', md: 'inline-flex' }, whiteSpace: 'nowrap' }}
                variant="contained">
                Report incident
            </Button>

            <Tooltip title="Report incident">
                <IconButton
                    aria-label="Report incident"
                    onClick={handleOpen}
                    sx={{
                        bgcolor: 'primary.main',
                        color: 'primary.contrastText',
                        display: { xs: 'inline-flex', md: 'none' },
                        '&:hover': { bgcolor: 'primary.main', opacity: 0.9 },
                    }}>
                    <AddIcon fontSize="small" />
                </IconButton>
            </Tooltip>

            { hasOpened &&
                <ReportIncidentDialog
                    defaultTeamSlug={props.defaultTeamSlug}
                    eventSlug={props.eventSlug}
                    onClose={handleClose}
                    open={open}
                    teams={props.teams} /> }
        </>
    );
}
