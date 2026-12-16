// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import dynamic from 'next/dynamic';
import { useCallback, useState } from 'react';

import AddIcon from '@mui/icons-material/Add';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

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

    const handleOpen = useCallback(() => {
        setHasOpened(true);
        setOpen(true);
    }, []);

    const handleClose = useCallback(() => {
        setOpen(false);
    }, []);

    return (
        <>
            <DesktopReportButton
                color="primary"
                onClick={handleOpen}
                size="small"
                startIcon={ <AddIcon fontSize="small" /> }
                variant="contained">
                Report incident
            </DesktopReportButton>

            <Tooltip title="Report incident">
                <MobileReportButton
                    aria-label="Report incident"
                    onClick={handleOpen}>
                    <AddIcon fontSize="small" />
                </MobileReportButton>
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

const DesktopReportButton = styled(Button)(({ theme }) => ({
    display: 'none',
    whiteSpace: 'nowrap',

    [theme.breakpoints.up('md')]: {
        display: 'inline-flex',
    },
}));

const MobileReportButton = styled(IconButton)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.primary.main,
        color: palette.primary.contrastText,

        '&:hover': {
            backgroundColor: palette.primary.main,
            opacity: 0.9,
        },

        [theme.breakpoints.up('md')]: {
            display: 'none',
        },
    };
});
