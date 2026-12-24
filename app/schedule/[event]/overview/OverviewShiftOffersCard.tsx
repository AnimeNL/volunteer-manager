// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import MuiLink from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { OverviewPendingShiftOffer, OverviewShiftOffersData }
    from './OverviewShiftOffersSelector';
import { Avatar } from '@components/Avatar';
import { OverviewExpandableCard } from './OverviewExpandableCard';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { ScheduleRowContent } from '../components/ScheduleRowPrimitives';
import { TeamDot } from '../components/TeamDot';
import { VolunteerContactActions } from '../volunteers/VolunteerContactActions';
import { formatShortRelativeTime, formatVolunteerNames } from '../lib/format';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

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
            } else {
                setError(response.error ?? 'Unable to update this shift offer.');
            }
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
                    <OfferRowButton
                        key={offer.assignmentId}
                        onClick={() => {
                            setError(undefined);
                            setSelectedOffer(offer);
                        }}>
                        <ScheduleRowContent
                            endAdornment={
                                <ChevronRightIcon
                                    fontSize="small"
                                    sx={{ color: 'text.secondary', flexShrink: 0 }} />
                            }
                            highlighted={false}
                            leading={ <Avatar src={offer.avatar}>{offer.name}</Avatar> }
                            state="default"
                            subtitle={
                                <Stack
                                    component="span"
                                    direction="row"
                                    spacing={0.75}
                                    sx={{
                                        alignItems: 'center',
                                        display: 'inline-flex',
                                        maxWidth: '100%',
                                    }}>
                                    <TeamDot color={offer.teamColourLight} size={6} />
                                    <Box
                                        component="span"
                                        sx={{
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                        }}>
                                        {offer.teamName} · {offer.shiftName} ·{' '}
                                        {offer.shiftTimeLabel}
                                    </Box>
                                </Stack>
                            }
                            title={offer.name}
                            trailing="Review" />
                    </OfferRowButton>
                )) }
            </OverviewExpandableCard>

            <ResponsiveDialog
                additionalButtons={
                    selectedOffer &&
                    <>
                        <Button
                            color="error"
                            disabled={!!decision}
                            loading={decision === 'decline'}
                            onClick={() => handleDecision(/* approved= */ false)}
                            variant="outlined">
                            Decline
                        </Button>
                        <Button
                            disabled={!!decision}
                            loading={decision === 'approve'}
                            onClick={() => handleDecision(/* approved= */ true)}
                            variant="contained">
                            Approve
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
                                    sx={{ fontWeight: 600 }}
                                    underline="hover"
                                    variant="subtitle2">
                                    {selectedOffer.name}
                                </MuiLink>
                                <Box>
                                    <TeamBadgeChip
                                        colourDark={selectedOffer.teamColourDark}
                                        colourLight={selectedOffer.teamColourLight}
                                        label={
                                            <Stack
                                                direction="row"
                                                spacing={0.5}
                                                sx={{ alignItems: 'center' }}>
                                                <TeamDot color="currentColor" size={6} />
                                                <span>{selectedOffer.teamName}</span>
                                            </Stack>
                                        }
                                        size="small" />
                                </Box>
                            </Stack>
                            { !!selectedOffer.phoneNumber &&
                                <VolunteerContactActions
                                    name={selectedOffer.name}
                                    phoneNumber={selectedOffer.phoneNumber} /> }
                        </Stack>

                        <ShiftSummaryTile spacing={0.25}>
                            <Typography sx={{ fontWeight: 600 }} variant="body2">
                                {selectedOffer.shiftName}
                            </Typography>
                            <Typography color="textSecondary" variant="caption">
                                {selectedOffer.shiftTimeLabel} · Requested{' '}
                                {formatShortRelativeTime(selectedOffer.offerRequestedMs, nowMs)}
                            </Typography>
                        </ShiftSummaryTile>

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

const OfferRowButton = styled(ButtonBase)(({ theme }) => ({
    alignItems: 'center',
    color: 'inherit',
    display: 'flex',
    gap: theme.spacing(1.5),
    padding: theme.spacing(1.25, 1.5),
    textAlign: 'left',
    transition: theme.transitions.create('background-color', {
        duration: theme.transitions.duration.shorter,
    }),
    width: '100%',
    '&:hover': {
        backgroundColor: (theme.vars || theme).palette.action.hover,
    },
}));

const ShiftSummaryTile = styled(Stack)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.sheet,
    borderRadius: kIconBadgeSmBorderRadiusPx,
    padding: theme.spacing(1.25, 1.5),
}));

const TeamBadgeChip = styled(Chip, {
    shouldForwardProp: prop => prop !== 'colourDark' && prop !== 'colourLight',
})<{ colourDark: string; colourLight: string }>(({ colourDark, colourLight, theme }) => ({
    backgroundColor: mixColor(colourLight, 14),
    color: colourLight,
    ...theme.applyStyles('dark', {
        backgroundColor: mixColor(colourDark, 16),
        color: colourDark,
    }),
}));
