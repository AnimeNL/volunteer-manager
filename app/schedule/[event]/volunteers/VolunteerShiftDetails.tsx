// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import Alert from '@mui/material/Alert';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import MuiLink from '@mui/material/Link';
import OutlinedFlagIcon from '@mui/icons-material/OutlinedFlag';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { VolunteerShiftEntry } from './VolunteerDirectory';
import { ActionPillButton } from '../components/ActionPillButton';
import { ConfirmActionButton } from '../components/ConfirmActionButton';
import { ShiftDetailTile } from './ShiftDetailTile';
import { ShiftPersonList } from './ShiftPersonList';
import { ShiftStatusBanner } from './ShiftStatusBanner';
import { VolunteerShiftOfferButton } from './VolunteerShiftOfferButton';
import { getSchedulePath } from '../lib/navigationTypes';

import { cancelBackupShift } from '../schedule/open/BackupOfferActions';
import { cancelShiftOffer } from './VolunteerShiftOfferActions';
import { cancelShiftSwap } from './VolunteerShiftSwapActions';

/**
 * Mobile overflow cap for post-shift relief lists.
 */
const kMaxVisibleAfterMobile = 3;

/**
 * Props accepted by the `<VolunteerShiftDetails>` component.
 */
interface VolunteerShiftDetailsProps {
    entry: VolunteerShiftEntry;
    eventSlug: string;
    isSelf: boolean;
}

/**
 * Renders the "No relief" indicator either as a compact pill in the shift header or inline beside
 * the colleagues tile heading.
 */
function NoReliefIndicator(props: { variant: 'inline' | 'pill' }) {
    if (props.variant === 'pill') {
        return (
            <Chip
                color="warning"
                icon={ <OutlinedFlagIcon fontSize="inherit" /> }
                label="No relief"
                variant="tonal" />
        );
    }

    return (
        <Stack direction="row" spacing={0.5} sx={{
            alignItems: 'center',
            color: 'warning.main',
            flexShrink: 0,
            typography: 'caption',
        }}>
            <OutlinedFlagIcon fontSize="inherit" />
            <Typography color="inherit" sx={{ fontWeight: 500, whiteSpace: 'nowrap' }} variant="caption">
                No relief
            </Typography>
        </Stack>
    );
}

/**
 * Renders the expanded operational details for a shift: location, high-contrast "View details" CTA,
 * cross-team colleagues, and post-shift coverage or minimal relief notice.
 */
export function VolunteerShiftDetails(props: VolunteerShiftDetailsProps) {
    const { entry, eventSlug, isSelf } = props;
    const { activityId, assignmentId, backupCancelState, fullTime, isSoleBackupCover, offerAction,
        offerStatus, pendingSwap, requiresOfferApproval, shiftDetails, teamName, title } = entry;
    const { after, colleagues, hideColleagues = false, hideNoRelief = false,
        location } = shiftDetails;

    const hasColleagues = colleagues.length > 0;
    const hasAfter = after.length > 0;
    const showBackupCancelButton = isSelf && !!backupCancelState;
    const showOfferButton = isSelf && !!offerAction;
    const isPendingOffer = offerStatus === 'pending';
    const offerShareMessage = fullTime
        ? `Can anyone cover my ${title} shift (${fullTime})?`
        : `Can anyone cover my ${title} shift?`;
    const showSoloLabel = !location && !hasColleagues && !hideColleagues;
    const showNoRelief = !hasAfter && !hideNoRelief;
    const showNoReliefPill = !hasColleagues && showNoRelief;
    const showHeaderRow = !!location || showSoloLabel || showNoReliefPill ||
        showBackupCancelButton || showOfferButton || activityId !== undefined;
    const locationNode = location && (
        location.id !== undefined ? (
            <MuiLink
                component={Link}
                href={getSchedulePath(eventSlug, `/locations/${location.id}`)}
                noWrap
                sx={{ color: 'secondary.contrastText', minWidth: 0 }}
                underline="hover"
                variant="body2">
                {location.label}
            </MuiLink>
        ) : (
            <Typography
                noWrap
                sx={{ color: 'secondary.contrastText', minWidth: 0 }}
                variant="body2">
                {location.label}
            </Typography>
        )
    );

    return (
        <Stack spacing={1.5} sx={{ px: 1.5, pb: 1.5, pt: 0.25 }} useFlexGap>
            { showHeaderRow &&
                <Stack direction="row" spacing={1} useFlexGap sx={{
                    alignItems: 'center',
                    minWidth: 0,
                    px: 0.25,
                }}>
                    { !!location &&
                        <Stack direction="row" spacing={0.75} useFlexGap
                               sx={{ alignItems: 'center', minWidth: 0 }}>
                            <PlaceOutlinedIcon
                                fontSize="small"
                                sx={{ color: 'primary.main', flexShrink: 0 }} />
                            {locationNode}
                        </Stack> }
                    { !location && showSoloLabel &&
                        <Typography color="textSecondary" variant="caption">
                            Solo shift
                        </Typography> }

                    <Stack direction="row" spacing={0.75} useFlexGap
                           sx={{ alignItems: 'center', flexShrink: 0, ml: 'auto' }}>
                        { showNoReliefPill &&
                            <NoReliefIndicator variant="pill" /> }
                        { showBackupCancelButton &&
                            <ConfirmActionButton
                                action={cancelBackupShift.bind(
                                    null, { event: eventSlug, scheduleId: assignmentId })}
                                confirmColor="error"
                                confirmLabel="Cancel backup"
                                disabled={backupCancelState === 'past-cutoff'}
                                icon={ <CancelOutlinedIcon fontSize="small" /> }
                                iconTone="error"
                                label="Cancel"
                                startIcon={ <CancelOutlinedIcon fontSize="small" /> }
                                successToast={{
                                    key: `backup-cancel-${assignmentId}`,
                                    message: 'Backup shift cancelled',
                                }}
                                title="Cancel backup shift?">
                                <Stack spacing={1.5} useFlexGap>
                                    <Typography color="textSecondary" variant="body2">
                                        You’re removing yourself from <strong>{title}</strong>
                                        {fullTime ? ` (${fullTime})` : ''}. This slot will open
                                        back up for other volunteers.
                                    </Typography>
                                    { !!isSoleBackupCover &&
                                        <Alert severity="warning">
                                            You’re currently the only backup volunteer for this
                                            slot. Cancelling leaves this hour without backup cover
                                            until someone else steps in.
                                        </Alert> }
                                </Stack>
                            </ConfirmActionButton> }
                        { showOfferButton && offerAction === 'chooser' &&
                            <ActionPillButton
                                LinkComponent={Link}
                                href={getSchedulePath(
                                    eventSlug, `/schedule/offer/${assignmentId}`)}
                                size="small"
                                startIcon={ <SwapHorizIcon fontSize="small" /> }>
                                Offer
                            </ActionPillButton> }
                        { showOfferButton && offerAction === 'direct-offer' &&
                            <VolunteerShiftOfferButton
                                assignmentId={assignmentId}
                                eventSlug={eventSlug}
                                fullTime={fullTime}
                                requiresOfferApproval={requiresOfferApproval}
                                teamName={teamName}
                                title={title} /> }
                        { showOfferButton && offerAction === 'past-cutoff' &&
                            <ActionPillButton
                                disabled
                                size="small"
                                startIcon={ <SwapHorizIcon fontSize="small" /> }>
                                Offer
                            </ActionPillButton> }
                        { activityId !== undefined &&
                            <ActionPillButton
                                LinkComponent={Link}
                                endIcon={ <ChevronRightIcon fontSize="small" sx={{ ml: -0.5 }} /> }
                                href={getSchedulePath(eventSlug, `/events/${activityId}`)}
                                size="small"
                                tone="primary">
                                Details
                            </ActionPillButton> }
                    </Stack>
                </Stack> }

            { showBackupCancelButton && backupCancelState === 'past-cutoff' &&
                <Typography color="textSecondary" sx={{ mt: -0.75, px: 0.25 }} variant="caption">
                    Starts soon · contact a team lead if you can’t cover this backup slot.
                </Typography> }

            { showOfferButton && offerAction === 'past-cutoff' &&
                <Typography color="textSecondary" sx={{ mt: -0.75, px: 0.25 }} variant="caption">
                    Starts soon · contact a team lead if you can’t make this shift.
                </Typography> }

            { (hasColleagues || hasAfter) &&
                <Grid container spacing={1.5}>
                    { hasColleagues &&
                        <ShiftDetailTile
                            halfWidth={hasAfter}
                            heading={`Working with · ${colleagues.length}`}
                            trailing={showNoRelief && <NoReliefIndicator variant="inline" />}>
                            <ShiftPersonList eventSlug={eventSlug} people={colleagues} />
                        </ShiftDetailTile> }

                    { hasAfter &&
                        <ShiftDetailTile
                            halfWidth={hasColleagues}
                            heading={isSelf ? 'After your shift' : 'After this shift'}
                            trailing={!hasColleagues && !hideColleagues &&
                                <Typography color="textSecondary" variant="caption">
                                    Solo shift
                                </Typography>}>
                            <ShiftPersonList
                                eventSlug={eventSlug}
                                mobileMaxVisible={kMaxVisibleAfterMobile}
                                people={after}
                                showUntil />
                        </ShiftDetailTile> }
                </Grid> }
            { isSelf && !!offerStatus &&
                <ShiftStatusBanner
                    cancelConfirm={{
                        confirmLabel: 'Cancel offer',
                        description: (
                            <>
                                You’ll keep <strong>{title}</strong>
                                {fullTime ? ` (${fullTime})` : ''} on your schedule and remove it
                                from open cover.
                            </>
                        ),
                        title: 'Cancel shift offer?',
                    }}
                    cancelToast={{
                        key: `shift-offer-${assignmentId}`,
                        message: 'Shift offer cancelled',
                    }}
                    description={isPendingOffer
                        ? 'A lead will reach out soon. You’re still expected to work this shift ' +
                            'until it’s reassigned.'
                        : 'Your shift is open for cover, but you’re still expected to work it ' +
                            'until someone claims it.'}
                    heading={isPendingOffer ? 'Waiting for lead approval' : 'Open for cover'}
                    icon={isPendingOffer
                        ? <ScheduleOutlinedIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} />
                        : <SwapHorizIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} />}
                    onCancel={cancelShiftOffer.bind(
                        null, { event: eventSlug, scheduleId: assignmentId })}
                    share={!isPendingOffer ? {
                        copyPrefix: offerShareMessage,
                        errorMessage: 'Unable to share this shift automatically.',
                        text: offerShareMessage,
                        title: `Cover needed: ${title}`,
                        url: getSchedulePath(eventSlug, '/schedule/open'),
                    } : undefined}
                    tone="warning" /> }
            { isSelf && !!pendingSwap &&
                <ShiftStatusBanner
                    cancelConfirm={{
                        confirmLabel: 'Cancel invite',
                        description: (
                            <>
                                Your swap link with <strong>{pendingSwap.targetName}</strong> will
                                stop working and neither schedule will change.
                            </>
                        ),
                        title: 'Cancel swap invite?',
                    }}
                    cancelToast={{
                        key: `shift-swap-${pendingSwap.swapId}`,
                        message: 'Swap invite cancelled',
                    }}
                    description={`Trading for ${pendingSwap.targetShiftLabel}. Until they accept, ` +
                        'this shift is still yours.'}
                    heading={`Swap invite pending with ${pendingSwap.targetName}`}
                    icon={ <SwapHorizIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} /> }
                    onCancel={cancelShiftSwap.bind(
                        null, { event: eventSlug, swapId: pendingSwap.swapId })}
                    share={{
                        text: `Trading for ${pendingSwap.targetShiftLabel}`,
                        title: `Shift swap with ${pendingSwap.targetName}`,
                        url: pendingSwap.swapUrl,
                    }}
                    tone="accent" /> }
        </Stack>
    );
}
