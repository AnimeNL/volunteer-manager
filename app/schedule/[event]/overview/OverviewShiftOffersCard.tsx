// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import MuiLink from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { OverviewPendingShiftOffer, OverviewShiftOffersData }
    from './OverviewShiftOffersSelector';
import { Avatar } from '@components/Avatar';
import { OverviewExpandableCard, OverviewVolunteerRow } from './OverviewExpandableCard';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { TeamChip } from '../components/ScheduleChips';
import { VolunteerContactActions } from '../volunteers/VolunteerContactActions';
import { formatShortRelativeTime, formatVolunteerNames } from '../lib/format';
import { getSchedulePath } from '../lib/navigationTypes';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

import { decideShiftOffer } from '../volunteers/VolunteerShiftOfferActions';

/**
 * Props accepted by `<OverviewShiftOffersCard>`.
 */
interface OverviewShiftOffersCardProps {
    data: OverviewShiftOffersData;
    eventSlug: string;
    nowMs: number;
}

/**
 * Displays an expandable warning card on the schedule overview for subscribed team leads when
 * volunteers have offered up an assigned future shift for approval. Tapping a row opens an
 * in-portal review dialog to approve or decline without leaving the mobile schedule portal.
 */
export function OverviewShiftOffersCard(props: OverviewShiftOffersCardProps) {
    const { data, eventSlug, nowMs } = props;
    const { offers, teams } = data;

    const router = useRouter();
    const [ selectedOffer, setSelectedOffer ] = useState<OverviewPendingShiftOffer | undefined>();
    const [ decision, setDecision ] = useState<'approve' | 'decline' | undefined>();
    const [ error, setError ] = useState<string | undefined>();

    if (!offers.length)
        return null;

    const title = offers.length === 1
        ? '1 shift offer needs review'
        : `${offers.length} shift offers need review`;
    const names = formatVolunteerNames([ ...new Set(offers.map(offer => offer.firstName)) ]);

    const handleClose = () => {
        if (decision)
            return;

        setSelectedOffer(undefined);
        setError(undefined);
    };

    const handleDecision = async (approved: boolean) => {
        if (!selectedOffer || decision)
            return;

        setError(undefined);
        setDecision(approved ? 'approve' : 'decline');
        try {
            const response = await decideShiftOffer({
                approved,
                event: eventSlug,
                scheduleId: selectedOffer.assignmentId,
            });
            if (response.success) {
                setSelectedOffer(undefined);
                router.refresh();
                return;
            }
            setError(response.error ?? 'Unable to update this shift offer.');
        } catch {
            setError('Unable to update this shift offer.');
        } finally {
            setDecision(undefined);
        }
    };

    return (
        <>
            <OverviewExpandableCard
                icon={ <SwapHorizIcon fontSize="small" /> }
                subtitle={names}
                teams={teams}
                title={title}
                tone="error"
                unitLabel="shift offer">
                { offers.map(offer => (
                    <OverviewVolunteerRow
                        avatar={offer.avatar}
                        key={offer.assignmentId}
                        name={offer.name}
                        onClick={() => {
                            setError(undefined);
                            setSelectedOffer(offer);
                        }}
                        showTeam
                        subtitle={`${offer.shiftName} · ${offer.shiftTimeLabel}`}
                        teamColourDark={offer.teamColourDark}
                        teamColourLight={offer.teamColourLight}
                        teamName={offer.teamName}
                        trailing="Review" />
                )) }
            </OverviewExpandableCard>

            <ResponsiveDialog
                additionalButtons={
                    selectedOffer &&
                    <>
                        <Button
                            disabled={!!decision}
                            loading={decision === 'approve'}
                            onClick={() => handleDecision(/* approved= */ true)}
                            size="small"
                            variant="contained">
                            Approve
                        </Button>
                        <Button
                            color="error"
                            disabled={!!decision}
                            loading={decision === 'decline'}
                            onClick={() => handleDecision(/* approved= */ false)}
                            size="small"
                            variant="text">
                            Decline
                        </Button>
                    </>
                }
                closeLabel="Close"
                onClose={handleClose}
                open={!!selectedOffer}
                title="Review shift offer">
                { !!selectedOffer &&
                    <Stack spacing={1.5} useFlexGap>
                        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                            <Avatar src={selectedOffer.avatar}>{selectedOffer.name}</Avatar>
                            <Stack spacing={0.5} sx={{ flex: '1 1 auto', minWidth: 0 }}>
                                <MuiLink
                                    component={Link}
                                    href={getSchedulePath(
                                        eventSlug, `/volunteers/${selectedOffer.userId}`)}
                                    noWrap
                                    underline="hover"
                                    variant="subtitle2">
                                    {selectedOffer.name}
                                </MuiLink>
                                <Box>
                                    <TeamChip
                                        colour={selectedOffer.teamColourLight}
                                        colourDark={selectedOffer.teamColourDark}
                                        label={selectedOffer.teamName} />
                                </Box>
                            </Stack>
                            { !!selectedOffer.phoneNumber &&
                                <VolunteerContactActions
                                    name={selectedOffer.name}
                                    phoneNumber={selectedOffer.phoneNumber} /> }
                        </Stack>

                        <Stack
                            spacing={0.25}
                            sx={{
                                bgcolor: 'm3.sheet',
                                borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                                px: 1.5,
                                py: 1.25,
                            }}>
                            <Typography variant="subtitle2">
                                {selectedOffer.shiftName}
                            </Typography>
                            <Typography color="textSecondary" variant="caption">
                                {selectedOffer.shiftTimeLabel} · Requested{' '}
                                {formatShortRelativeTime(selectedOffer.offerRequestedMs, nowMs)}
                            </Typography>
                        </Stack>

                        <Typography color="textSecondary" variant="body2">
                            Approving opens this shift for teammates to claim. Declining keeps it
                            on {selectedOffer.firstName}’s schedule.
                        </Typography>

                        <Collapse in={!!error} unmountOnExit>
                            <Alert severity="error" onClose={() => setError(undefined)}>
                                {error}
                            </Alert>
                        </Collapse>
                    </Stack> }
            </ResponsiveDialog>
        </>
    );
}
