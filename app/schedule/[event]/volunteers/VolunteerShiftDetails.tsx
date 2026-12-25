// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import MuiLink from '@mui/material/Link';
import OutlinedFlagIcon from '@mui/icons-material/OutlinedFlag';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { BackupCancelState, PendingShiftSwap, ShiftOfferStatus, ShiftSwapState,
    VolunteerShiftDetails as VolunteerShiftDetailsData } from './VolunteerDirectory';
import { ShiftPersonList } from './ShiftPersonList';
import { ShiftActionPillButton, VolunteerShiftOfferButton } from './VolunteerShiftOfferButton';
import { VolunteerBackupCancelButton } from './VolunteerBackupCancelButton';
import { VolunteerShiftOfferWarning } from './VolunteerShiftOfferWarning';
import { VolunteerShiftSwapBanner, VolunteerShiftSwapButton } from './VolunteerShiftSwapButton';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx, kPillBorderRadius } from '../Constants';

/**
 * Mobile overflow cap for post-shift relief lists.
 */
const kMaxVisibleAfterMobile = 3;

/**
 * Props accepted by the `<VolunteerShiftDetails>` component.
 */
interface VolunteerShiftDetailsProps {
    activityId?: number;
    assignmentId: number;
    backupCancelState?: BackupCancelState;
    canOffer?: boolean;
    details: VolunteerShiftDetailsData;
    eventSlug: string;
    fullTime?: string;
    isSelf: boolean;
    isSoleBackupCover?: boolean;
    offerStatus?: ShiftOfferStatus;
    pendingSwap?: PendingShiftSwap;
    preferredSwapAssignmentId?: number;
    requiresOfferApproval?: boolean;
    swapState?: ShiftSwapState;
    swapTeamSlug?: string;
    targetFirstName?: string;
    targetName?: string;
    title: string;
}

/**
 * Renders the "No relief" indicator either as a compact pill in the shift header or inline beside
 * the colleagues tile heading.
 */
function NoReliefIndicator(props: { variant: 'inline' | 'pill' }) {
    if (props.variant === 'pill') {
        return (
            <Chip
                icon={ <OutlinedFlagIcon fontSize="inherit" /> }
                label="No relief"
                size="small"
                sx={{
                    bgcolor: mixColor('var(--mui-palette-warning-main)', 16),
                    color: 'warning.main',
                }} />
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
 * Reusable tonal tile for shift details and swap comparison summaries.
 */
export function ShiftDetailTile(props: React.PropsWithChildren<{
    halfWidth: boolean;
    heading: React.ReactNode;
    highlight?: boolean;
    trailing?: React.ReactNode;
}>) {
    return (
        <Grid size={{ xs: 12, md: props.halfWidth ? 6 : 12 }}>
            <Stack spacing={0.75} sx={{
                bgcolor: 'm3.sheet',
                borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                outline: props.highlight ? '1.5px solid' : undefined,
                outlineColor: props.highlight ? 'primary.main' : undefined,
                px: 1.5,
                py: 1.25,
            }}>
                <Stack direction="row" spacing={1} sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minWidth: 0,
                }}>
                    <Typography
                        color={props.highlight ? 'primary' : 'textSecondary'}
                        variant="overline">
                        {props.heading}
                    </Typography>
                    {props.trailing}
                </Stack>
                {props.children}
            </Stack>
        </Grid>
    );
}

/**
 * Renders the expanded operational details for a shift: location, high-contrast "View details" CTA,
 * cross-team colleagues, and post-shift coverage or minimal relief notice.
 */
export function VolunteerShiftDetails(props: VolunteerShiftDetailsProps) {
    const {
        activityId,
        assignmentId,
        backupCancelState,
        canOffer = false,
        details,
        eventSlug,
        fullTime,
        isSelf,
        isSoleBackupCover,
        offerStatus,
        pendingSwap,
        preferredSwapAssignmentId,
        requiresOfferApproval,
        swapState,
        swapTeamSlug,
        targetFirstName,
        targetName,
        title,
    } = props;
    const { after, colleagues, hideNoRelief = false, location } = details;

    const hasColleagues = colleagues.length > 0;
    const hasAfter = after.length > 0;
    const showBackupCancelButton = isSelf && !!backupCancelState;
    const showOfferButton = isSelf && (canOffer || !!offerStatus);
    const showSelfSwapButton = isSelf && !!swapTeamSlug;
    const showSwapButton = !isSelf && !!swapState;
    const showSoloLabel = !location && !hasColleagues;
    const showNoRelief = !hasAfter && !hideNoRelief;
    const showNoReliefPill = !hasColleagues && showNoRelief;
    const showHeaderRow = !!location || showSoloLabel || showNoReliefPill ||
        showBackupCancelButton || showOfferButton || showSelfSwapButton || showSwapButton ||
        activityId !== undefined;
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
                            <VolunteerBackupCancelButton
                                assignmentId={assignmentId}
                                eventSlug={eventSlug}
                                fullTime={fullTime}
                                isSoleBackupCover={isSoleBackupCover}
                                pastCutoff={backupCancelState === 'past-cutoff'}
                                title={title} /> }
                        { showOfferButton &&
                            <VolunteerShiftOfferButton
                                assignmentId={assignmentId}
                                eventSlug={eventSlug}
                                fullTime={fullTime}
                                offerStatus={offerStatus}
                                requiresOfferApproval={requiresOfferApproval}
                                title={title} /> }
                        { showSelfSwapButton &&
                            <ShiftActionPillButton
                                LinkComponent={Link}
                                href={getSchedulePath(
                                    eventSlug,
                                    `/volunteers/teams/${swapTeamSlug}?swap=${assignmentId}`)}
                                size="small"
                                startIcon={ <SwapHorizIcon fontSize="small" /> }>
                                Swap
                            </ShiftActionPillButton> }
                        { showSwapButton &&
                            <VolunteerShiftSwapButton
                                assignmentId={assignmentId}
                                eventSlug={eventSlug}
                                fullTime={fullTime}
                                preferredSwapAssignmentId={preferredSwapAssignmentId}
                                swapState={swapState}
                                targetFirstName={targetFirstName ?? targetName ?? 'them'}
                                targetName={targetName ?? 'your teammate'}
                                title={title} /> }
                        { activityId !== undefined &&
                            <MuiLink
                                component={Link}
                                href={getSchedulePath(eventSlug, `/events/${activityId}`)}
                                sx={{
                                    alignItems: 'center',
                                    bgcolor: 'primary.main',
                                    borderRadius: `${kPillBorderRadius}px`,
                                    color: 'primary.contrastText',
                                    display: 'inline-flex',
                                    fontWeight: 600,
                                    gap: 0.25,
                                    px: 1.25,
                                    py: 0.375,
                                    textDecoration: 'none',
                                    typography: 'caption',
                                    whiteSpace: 'nowrap',
                                    '&:hover': { opacity: 0.9, textDecoration: 'none' },
                                }}>
                                <span>Details</span>
                                <ChevronRightIcon fontSize="small" sx={{ mr: -0.5 }} />
                            </MuiLink> }
                    </Stack>
                </Stack> }

            { showBackupCancelButton && backupCancelState === 'past-cutoff' &&
                <Typography color="textSecondary" sx={{ mt: -0.75, px: 0.25 }} variant="caption">
                    Starts soon · contact a team lead if you can’t cover this backup slot.
                </Typography> }

            { showSwapButton && !swapState.eligible &&
                <Typography color="textSecondary" sx={{ mt: -0.75, px: 0.25 }} variant="caption">
                    Cannot swap: {swapState.reason}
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
                            trailing={!hasColleagues &&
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
                <VolunteerShiftOfferWarning
                    assignmentId={assignmentId}
                    eventSlug={eventSlug}
                    fullTime={fullTime}
                    offerStatus={offerStatus}
                    title={title} /> }
            { isSelf && !!pendingSwap &&
                <VolunteerShiftSwapBanner
                    eventSlug={eventSlug}
                    pendingSwap={pendingSwap} /> }
        </Stack>
    );
}
