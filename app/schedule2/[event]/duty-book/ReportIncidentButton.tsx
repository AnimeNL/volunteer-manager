// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { parseAsString, useQueryState } from 'nuqs';

import { TextFieldElement, useController } from '@components/proxy/react-hook-form-mui';

import AddIcon from '@mui/icons-material/Add';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import type { DutyBookTeam } from './dutyBookData';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { TeamDot } from '../components/TeamDot';
import { TeamFilterChip } from './DutyBookList';

import { kPillBorderRadius } from '../Constants';

import { reportIncident } from './DutyBookActions';

/**
 * Delay, in milliseconds, before triggering a second refresh so an asynchronously generated AI
 * summary replaces the pending placeholder automatically.
 */
const kRevealSummaryTimeoutMs = 10_000;

/**
 * Minimum number of characters required for a Duty Book incident report.
 */
const kMinimumIncidentLength = 8;

/**
 * Form payload for reporting a new Duty Book incident.
 */
interface ReportIncidentFormValues {
    incident: string;
    team: string;
}

/**
 * Props accepted by `<ReportIncidentButton>`.
 */
interface ReportIncidentButtonProps {
    defaultTeamSlug: string;
    eventSlug: string;
    teams: readonly DutyBookTeam[];
}

/**
 * Pill-chip team selector bound to the `team` field inside `<ResponsiveFormDialog>`.
 */
function TeamChipField(props: { teams: readonly DutyBookTeam[] }) {
    const { field } = useController<ReportIncidentFormValues, 'team'>({ name: 'team' });

    return (
        <Stack
            aria-label="Team"
            direction="row"
            role="group"
            spacing={0.75}
            sx={{ flexWrap: 'wrap', my: -0.5 }}
            useFlexGap>
            { props.teams.map(team => {
                const active = field.value === team.slug;
                return (
                    <TeamFilterChip
                        key={team.slug}
                        active={active}
                        aria-pressed={active}
                        onClick={() => field.onChange(team.slug)}
                        surface="dialog"
                        type="button">
                        <TeamDot color={team.colour} size={8} />
                        <span>{team.name}</span>
                    </TeamFilterChip>
                );
            }) }
        </Stack>
    );
}

/**
 * Header CTA trigger (primary pill on desktop, circular `+` button on mobile) and responsive form
 * dialog for reporting a new Duty Book incident.
 */
export function ReportIncidentButton(props: ReportIncidentButtonProps) {
    const { defaultTeamSlug, eventSlug, teams } = props;

    const router = useRouter();
    const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [ open, setOpen ] = useState(false);
    const [ , setActiveIncidentId ] = useQueryState('incident', parseAsString);
    const [ teamParam, setTeamParam ] = useQueryState('team', parseAsString);

    useEffect(() => {
        return () => {
            if (refreshTimerRef.current)
                clearTimeout(refreshTimerRef.current);
        };
    }, [ /* unmount cleanup */ ]);

    const initialTeamSlug = useMemo(() => {
        if (teamParam && teams.some(team => team.slug === teamParam))
            return teamParam;

        return defaultTeamSlug;
    }, [ defaultTeamSlug, teamParam, teams ]);

    const defaultValues = useMemo<ReportIncidentFormValues>(
        () => ({ incident: '', team: initialTeamSlug }),
        [ initialTeamSlug ]);

    async function handleSubmit(data: ReportIncidentFormValues) {
        const trimmed = (data.incident ?? '').trim();
        if (trimmed.length < kMinimumIncidentLength) {
            return {
                error: `Reports must have at least ${kMinimumIncidentLength} characters.`,
                success: false as const,
            };
        }

        const response = await reportIncident({
            event: eventSlug,
            incident: trimmed,
            team: data.team || initialTeamSlug,
        });

        if (!response.success)
            return response;

        if (teamParam && teamParam !== data.team)
            void setTeamParam(null);

        void setActiveIncidentId(`${response.incidentId}`);

        if (refreshTimerRef.current)
            clearTimeout(refreshTimerRef.current);

        refreshTimerRef.current = setTimeout(() => {
            router.refresh();
        }, kRevealSummaryTimeoutMs);

        return { close: true, refresh: true, success: true as const };
    }

    return (
        <>
            <DesktopReportButton
                color="primary"
                disableElevation
                onClick={() => setOpen(true)}
                size="small"
                startIcon={ <AddIcon fontSize="small" /> }
                variant="contained">
                Report incident
            </DesktopReportButton>

            <Tooltip title="Report incident">
                <MobileReportButton
                    aria-label="Report incident"
                    onClick={() => setOpen(true)}>
                    <AddIcon fontSize="small" />
                </MobileReportButton>
            </Tooltip>

            <ResponsiveFormDialog
                closeLabel="Cancel"
                defaultValues={defaultValues}
                description={
                    'Be clear and concise, and include enough information for the report to be ' +
                    'informative to others without sharing sensitive information.'
                }
                onClose={() => setOpen(false)}
                onSubmit={handleSubmit}
                open={open}
                submitLabel="Report"
                title="Please describe what happened">
                { teams.length > 1 && <TeamChipField teams={teams} /> }
                <TextFieldElement
                    fullWidth
                    minRows={3}
                    multiline
                    name="incident"
                    placeholder="Incident…"
                    required
                    size="small"
                    slotProps={{
                        htmlInput: {
                            'aria-label': 'Incident description',
                        },
                    }} />
            </ResponsiveFormDialog>
        </>
    );
}

const DesktopReportButton = styled(Button)(({ theme }) => ({
    borderRadius: kPillBorderRadius,
    display: 'none',
    fontWeight: 600,
    paddingLeft: theme.spacing(1.75),
    paddingRight: theme.spacing(1.75),
    textTransform: 'none',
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
        height: 36,
        width: 36,

        '&:hover': {
            backgroundColor: palette.primary.main,
            opacity: 0.9,
        },

        [theme.breakpoints.up('md')]: {
            display: 'none',
        },
    };
});
