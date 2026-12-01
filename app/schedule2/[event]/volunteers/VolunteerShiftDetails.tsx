// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Grid from '@mui/material/Grid';
import MuiLink from '@mui/material/Link';
import OutlinedFlagIcon from '@mui/icons-material/OutlinedFlag';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { VolunteerShiftDetails as VolunteerShiftDetailsData } from '../lib/data/volunteerScheduleData';
import { ShiftPersonList } from './ShiftPersonList';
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
    details: VolunteerShiftDetailsData;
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
            <Stack
                component="span"
                direction="row"
                spacing={0.5}
                sx={{
                    alignItems: 'center',
                    bgcolor: mixColor('var(--mui-palette-warning-main)', 16),
                    borderRadius: `${kPillBorderRadius}px`,
                    color: 'warning.main',
                    fontWeight: 600,
                    px: 1,
                    py: 0.375,
                    typography: 'caption',
                    whiteSpace: 'nowrap',
                }}>
                <OutlinedFlagIcon fontSize="inherit" />
                <span>No relief</span>
            </Stack>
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
    const { activityId, details, eventSlug, isSelf } = props;
    const { after, colleagues, location } = details;

    const hasColleagues = colleagues.length > 0;
    const hasAfter = after.length > 0;
    const showSoloLabel = !location && !hasColleagues;
    const showNoReliefPill = !hasColleagues && !hasAfter;
    const showHeaderRow = !!location || showSoloLabel || showNoReliefPill ||
        activityId !== undefined;

    return (
        <Stack spacing={1.5} sx={{ px: 1.5, pb: 1.5, pt: 0.25 }} useFlexGap>
            { showHeaderRow &&
                <Stack direction="row" spacing={1} sx={{
                    alignItems: 'center',
                    minWidth: 0,
                    px: 0.25,
                }}>
                    { location ? (
                        <Stack direction="row" spacing={0.75}
                               sx={{ alignItems: 'center', minWidth: 0 }}>
                            <PlaceOutlinedIcon
                                fontSize="small"
                                sx={{ color: 'primary.main', flexShrink: 0 }} />
                            { location.id !== undefined ? (
                                <MuiLink
                                    component={Link}
                                    href={getSchedulePath(eventSlug, `/locations/${location.id}`)}
                                    noWrap
                                    sx={{ color: 'secondary.contrastText' }}
                                    underline="hover"
                                    variant="body2">
                                    {location.label}
                                </MuiLink>
                            ) : (
                                <Typography
                                    noWrap
                                    sx={{ color: 'secondary.contrastText' }}
                                    variant="body2">
                                    {location.label}
                                </Typography>
                            ) }
                        </Stack>
                    ) : (
                        showSoloLabel &&
                            <Typography color="textSecondary" variant="caption">
                                Solo shift
                            </Typography>
                    ) }

                    <Stack direction="row" spacing={0.75}
                           sx={{ alignItems: 'center', flexShrink: 0, ml: 'auto' }}>
                        { showNoReliefPill &&
                            <NoReliefIndicator variant="pill" /> }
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
                                <span>View details</span>
                                <ChevronRightIcon fontSize="small" sx={{ mr: -0.5 }} />
                            </MuiLink> }
                    </Stack>
                </Stack> }

            { (hasColleagues || hasAfter) &&
                <Grid container spacing={1.5}>
                    { hasColleagues &&
                        <Grid size={{ xs: 12, md: hasAfter ? 6 : 12 }}>
                            <Stack spacing={0.75} sx={{
                                bgcolor: 'm3.sheet',
                                borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                                px: 1.5,
                                py: 1.25,
                            }}>
                                <Stack direction="row" spacing={1} sx={{
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    minWidth: 0,
                                }}>
                                    <Typography color="textSecondary" variant="overline">
                                        Working with · {colleagues.length}
                                    </Typography>
                                    { !hasAfter &&
                                        <NoReliefIndicator variant="inline" /> }
                                </Stack>
                                <ShiftPersonList eventSlug={eventSlug} people={colleagues} />
                            </Stack>
                        </Grid> }

                    { hasAfter &&
                        <Grid size={{ xs: 12, md: hasColleagues ? 6 : 12 }}>
                            <Stack spacing={0.75} sx={{
                                bgcolor: 'm3.sheet',
                                borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                                px: 1.5,
                                py: 1.25,
                            }}>
                                <Stack direction="row" spacing={1} sx={{
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                }}>
                                    <Typography color="textSecondary" variant="overline">
                                        {isSelf ? 'After your shift' : 'After this shift'}
                                    </Typography>
                                    { !hasColleagues &&
                                        <Typography color="textSecondary" variant="caption">
                                            Solo shift
                                        </Typography> }
                                </Stack>
                                <ShiftPersonList
                                    eventSlug={eventSlug}
                                    mobileMaxVisible={kMaxVisibleAfterMobile}
                                    people={after}
                                    showUntil />
                            </Stack>
                        </Grid> }
                </Grid> }
        </Stack>
    );
}
