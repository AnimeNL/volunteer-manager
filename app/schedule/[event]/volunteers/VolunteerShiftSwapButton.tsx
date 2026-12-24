// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { PendingShiftSwap, ShiftSwapCandidate, ShiftSwapClash, ShiftSwapState }
    from './VolunteerDirectory';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { ShiftActionPillButton } from './VolunteerShiftOfferButton';
import { copyShiftLink, shareShiftLink, toAbsoluteScheduleUrl, useCanWebShare }
    from './shareShiftLink';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

import { cancelShiftSwap, createShiftSwap } from './VolunteerShiftSwapActions';

/**
 * Props accepted by `<VolunteerShiftSwapButton>`.
 */
interface VolunteerShiftSwapButtonProps {
    assignmentId: number;
    eventSlug: string;
    fullTime?: string;
    preferredSwapAssignmentId?: number;
    swapState: ShiftSwapState;
    targetFirstName: string;
    targetName: string;
    title: string;
}

/**
 * Formats a concise human-readable clash description for a swap candidate row.
 */
function formatClashLabel(clash: ShiftSwapClash, targetFirstName: string): string {
    switch (clash.kind) {
        case 'viewer':
            return `Clashes with ${clash.shiftName}`;
        case 'target':
            return `Clashes for ${targetFirstName}`;
        case 'both':
            return 'Clashes for both of you';
    }
}

/**
 * Compact tonal pill button rendered on a same-team colleague's shift details, opening a 1-step
 * picker dialog to create a shareable shift-swap invite link.
 */
export function VolunteerShiftSwapButton(props: VolunteerShiftSwapButtonProps) {
    const {
        assignmentId, eventSlug, fullTime, preferredSwapAssignmentId, swapState,
        targetFirstName, targetName, title,
    } = props;

    const router = useRouter();
    const canWebShare = useCanWebShare();
    const [ copied, setCopied ] = useState(false);
    const [ error, setError ] = useState<string | undefined>();
    const [ open, setOpen ] = useState(false);
    const [ selectedId, setSelectedId ] = useState<number | undefined>();
    const [ swapUrl, setSwapUrl ] = useState<string | undefined>();
    const [ loading, startTransition ] = useTransition();

    const preferredCompatible = preferredSwapAssignmentId !== undefined &&
        swapState.eligible &&
        swapState.candidates.some(
            candidate => candidate.assignmentId === preferredSwapAssignmentId &&
                !candidate.clash && candidate.pendingSwapTarget === undefined)
        ? preferredSwapAssignmentId
        : undefined;
    const firstCompatible = swapState.eligible
        ? swapState.candidates.find(
            candidate => !candidate.clash && candidate.pendingSwapTarget === undefined)?.assignmentId
        : undefined;
    const activeSelection = selectedId ?? preferredCompatible ?? firstCompatible;

    const candidateGroups: { candidates: ShiftSwapCandidate[]; dayLabel: string }[] = [];
    if (swapState.eligible) {
        for (const candidate of swapState.candidates) {
            const last = candidateGroups.at(-1);
            if (last?.dayLabel === candidate.dayLabel)
                last.candidates.push(candidate);
            else
                candidateGroups.push({ candidates: [ candidate ], dayLabel: candidate.dayLabel });
        }
    }

    function handleClose() {
        setOpen(false);
        setCopied(false);
        setError(undefined);
        if (swapUrl) {
            setSwapUrl(undefined);
            router.refresh();
        }
    }

    function handleCreate() {
        if (!activeSelection)
            return;

        setError(undefined);
        startTransition(async () => {
            try {
                const response = await createShiftSwap({
                    event: eventSlug,
                    requesterScheduleId: activeSelection,
                    targetScheduleId: assignmentId,
                });
                if (response.success && 'swapUrl' in response && response.swapUrl) {
                    setSwapUrl(response.swapUrl);
                } else {
                    setError(!response.success
                        ? response.error
                        : 'Unable to create this swap link.');
                }
            } catch {
                setError('Unable to create this swap link.');
            }
        });
    }

    const absoluteSwapUrl = swapUrl ? toAbsoluteScheduleUrl(swapUrl) : undefined;

    async function handleCopy(url: string) {
        if (await copyShiftLink(url))
            setCopied(true);
        else
            setError('Unable to copy link automatically.');
    }

    async function handleShare(url: string) {
        const result = await shareShiftLink({
            title: `Shift swap with ${targetFirstName}`,
            text: `Swap invite for ${title}${fullTime ? ` (${fullTime})` : ''}`,
            url,
        });
        if (result === 'copied')
            setCopied(true);
        else if (result === 'failed')
            setError('Unable to share link automatically.');
    }

    return (
        <>
            <ShiftActionPillButton
                disabled={!swapState.eligible}
                onClick={() => setOpen(true)}
                size="small"
                startIcon={ <SwapHorizIcon fontSize="small" /> }>
                Swap
            </ShiftActionPillButton>

            { swapState.eligible &&
                <ResponsiveDialog
                    additionalButtons={
                        !swapUrl &&
                        <Button
                            disabled={loading || !activeSelection}
                            loading={loading}
                            onClick={handleCreate}
                            variant="contained">
                            Create swap link
                        </Button>
                    }
                    closeLabel={swapUrl ? 'Done' : 'Cancel'}
                    onClose={handleClose}
                    open={open}
                    title={swapUrl ? `Share swap link with ${targetName}` : `Swap with ${targetName}?`}>
                    { !swapUrl &&
                        <Stack spacing={1.5} useFlexGap>
                            <Typography color="textSecondary" variant="body2">
                                Choose one of your shifts to trade for{' '}
                                <strong>{title}</strong>{fullTime ? ` (${fullTime})` : ''}.
                            </Typography>
                            <Stack spacing={1.5}>
                                { candidateGroups.map(group => (
                                    <Stack key={group.dayLabel} spacing={0.75}>
                                        <Typography
                                            color="textSecondary"
                                            sx={{ px: 0.25 }}
                                            variant="overline">
                                            {group.dayLabel}
                                        </Typography>
                                        { group.candidates.map(candidate => {
                                            const hasPendingSwap =
                                                candidate.pendingSwapTarget !== undefined;
                                            const disabled = !!candidate.clash || hasPendingSwap;
                                            const selected = !disabled &&
                                                activeSelection === candidate.assignmentId;
                                            const pendingLabel = hasPendingSwap
                                                ? (candidate.pendingSwapTarget
                                                    ? `Pending · ${candidate.pendingSwapTarget}`
                                                    : 'Swap pending')
                                                : undefined;
                                            const clashLabel = !hasPendingSwap && candidate.clash
                                                ? formatClashLabel(candidate.clash, targetFirstName)
                                                : undefined;

                                            return (
                                                <CandidateRow
                                                    key={candidate.assignmentId}
                                                    aria-pressed={selected}
                                                    disabled={disabled}
                                                    onClick={() => setSelectedId(candidate.assignmentId)}
                                                    selected={selected}
                                                    type="button">
                                                    <CandidateHeader>
                                                        <Typography
                                                            color={selected
                                                                ? 'primary'
                                                                : 'textPrimary'}
                                                            noWrap
                                                            sx={{ fontWeight: 600, minWidth: 0 }}
                                                            variant="body2">
                                                            {candidate.title}
                                                        </Typography>
                                                        <Typography
                                                            color="textSecondary"
                                                            sx={{
                                                                flexShrink: 0,
                                                                fontVariantNumeric: 'tabular-nums',
                                                                whiteSpace: 'nowrap',
                                                            }}
                                                            variant="caption">
                                                            {candidate.time}
                                                        </Typography>
                                                    </CandidateHeader>
                                                    { !!pendingLabel &&
                                                        <Typography
                                                            color="textSecondary"
                                                            noWrap
                                                            sx={{ display: 'block', minWidth: 0 }}
                                                            variant="caption">
                                                            {pendingLabel}
                                                        </Typography> }
                                                    { !!clashLabel &&
                                                        <ConflictFooter title={clashLabel}>
                                                            <EventBusyOutlinedIcon
                                                                fontSize="small"
                                                                sx={{
                                                                    color: 'warning.main',
                                                                    flexShrink: 0,
                                                                }} />
                                                            <Typography
                                                                color="textSecondary"
                                                                noWrap
                                                                sx={{ minWidth: 0 }}
                                                                variant="caption">
                                                                {clashLabel}
                                                            </Typography>
                                                        </ConflictFooter> }
                                                </CandidateRow>
                                            );
                                        }) }
                                    </Stack>
                                )) }
                            </Stack>
                            <Typography color="textSecondary" variant="caption">
                                No notification is sent automatically. Share the link with{' '}
                                {targetFirstName} to confirm; nothing changes until they accept.
                            </Typography>
                        </Stack> }

                    { !!absoluteSwapUrl &&
                        <Stack spacing={1.5} useFlexGap>
                            <Typography color="textSecondary" variant="body2">
                                Send this link to <strong>{targetName}</strong>. Only they can
                                accept it, and nothing changes until they do.
                            </Typography>
                            <Typography
                                component="div"
                                sx={{
                                    bgcolor: 'm3.sheet',
                                    borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                                    color: 'primary.main',
                                    fontFamily: 'monospace',
                                    overflow: 'hidden',
                                    px: 1.5,
                                    py: 1,
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                }}
                                variant="caption">
                                {absoluteSwapUrl}
                            </Typography>
                            { canWebShare &&
                                <Stack direction="row" spacing={1}>
                                    <Button
                                        fullWidth
                                        onClick={() => handleShare(absoluteSwapUrl)}
                                        startIcon={ <ShareOutlinedIcon fontSize="small" /> }
                                        variant="contained">
                                        Share
                                    </Button>
                                    <Button
                                        fullWidth
                                        onClick={() => handleCopy(absoluteSwapUrl)}
                                        startIcon={ <ContentCopyIcon fontSize="small" /> }
                                        variant="outlined">
                                        { copied ? 'Link copied' : 'Copy link' }
                                    </Button>
                                </Stack> }
                            { !canWebShare &&
                                <Button
                                    fullWidth
                                    onClick={() => handleCopy(absoluteSwapUrl)}
                                    startIcon={ <ContentCopyIcon fontSize="small" /> }
                                    variant="contained">
                                    { copied ? 'Link copied' : 'Copy link' }
                                </Button> }
                        </Stack> }

                    <Collapse in={!!error} unmountOnExit>
                        <Alert severity="error" onClose={() => setError(undefined)} sx={{ mt: 1.5 }}>
                            {error}
                        </Alert>
                    </Collapse>
                </ResponsiveDialog> }
        </>
    );
}

/**
 * Compact tonal banner rendered on the requester's own shift details when an outgoing swap invite
 * is pending, allowing them to re-copy the invite link or cancel it.
 */
export function VolunteerShiftSwapBanner(props: {
    eventSlug: string;
    pendingSwap: PendingShiftSwap;
}) {
    const { eventSlug, pendingSwap } = props;

    const router = useRouter();
    const canWebShare = useCanWebShare();
    const [ copied, setCopied ] = useState(false);
    const [ error, setError ] = useState<string | undefined>();
    const [ loading, startTransition ] = useTransition();

    const absoluteSwapUrl = toAbsoluteScheduleUrl(pendingSwap.swapUrl);

    async function handleCopy() {
        if (await copyShiftLink(absoluteSwapUrl))
            setCopied(true);
        else
            setError('Unable to copy link automatically.');
    }

    async function handleShare() {
        const result = await shareShiftLink({
            title: `Shift swap with ${pendingSwap.targetName}`,
            text: `Trading for ${pendingSwap.targetShiftLabel}`,
            url: absoluteSwapUrl,
        });
        if (result === 'copied')
            setCopied(true);
        else if (result === 'failed')
            setError('Unable to share link automatically.');
    }

    function handleCancel() {
        setError(undefined);
        startTransition(async () => {
            try {
                const response = await cancelShiftSwap({
                    event: eventSlug,
                    swapId: pendingSwap.swapId,
                });
                if (response.success)
                    router.refresh();
                else
                    setError(response.error ?? 'Unable to cancel this swap invite.');
            } catch {
                setError('Unable to cancel this swap invite.');
            }
        });
    }

    return (
        <Stack spacing={1}>
            <SwapBanner spacing={1}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start', minWidth: 0 }}>
                    <SwapHorizIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} />
                    <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                        <Typography color="inherit" sx={{ fontWeight: 600 }} variant="caption">
                            Swap invite pending with {pendingSwap.targetName}
                        </Typography>
                        <Typography
                            color="inherit"
                            sx={{ lineHeight: 1.35, opacity: 0.9 }}
                            variant="caption">
                            Trading for {pendingSwap.targetShiftLabel}. Until they accept, this
                            shift is still yours.
                        </Typography>
                    </Stack>
                </Stack>
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                    { canWebShare &&
                        <BannerButton
                            onClick={handleShare}
                            size="small"
                            startIcon={ <ShareOutlinedIcon fontSize="inherit" /> }>
                            Share
                        </BannerButton> }
                    <BannerButton onClick={handleCopy} size="small">
                        { copied ? 'Copied' : 'Copy link' }
                    </BannerButton>
                    <BannerButton disabled={loading} onClick={handleCancel} size="small">
                        Cancel
                    </BannerButton>
                </Stack>
            </SwapBanner>
            <Collapse in={!!error} unmountOnExit>
                <Alert severity="error" onClose={() => setError(undefined)}>
                    {error}
                </Alert>
            </Collapse>
        </Stack>
    );
}

const CandidateRow = styled('button', {
    shouldForwardProp: prop => prop !== 'selected',
})<{ selected: boolean }>(({ selected, theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        alignItems: 'stretch',
        backgroundColor: palette.m3.sheet,
        border: selected
            ? `2px solid ${palette.primary.main}`
            : '2px solid transparent',
        borderRadius: kIconBadgeSmBorderRadiusPx,
        color: palette.text.primary,
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'inherit',
        gap: theme.spacing(0.5),
        minWidth: 0,
        padding: theme.spacing(1, 1.5),
        textAlign: 'left',
        width: '100%',
        '&:disabled': {
            cursor: 'not-allowed',
            opacity: 0.55,
        },
    };
});

const CandidateHeader = styled('span')(({ theme }) => ({
    alignItems: 'baseline',
    display: 'flex',
    gap: theme.spacing(1.5),
    justifyContent: 'space-between',
    minWidth: 0,
    width: '100%',
}));

const ConflictFooter = styled('span')(({ theme }) => ({
    alignItems: 'center',
    display: 'flex',
    gap: theme.spacing(0.5),
    minWidth: 0,
    width: '100%',
}));

const SwapBanner = styled(Stack)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: palette.m3.tileAccentC.background,
        borderRadius: kIconBadgeSmBorderRadiusPx,
        color: palette.m3.tileAccentC.text,
        padding: theme.spacing(1.25, 1.5),
    };
});

const BannerButton = styled(Button)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        ...theme.typography.caption,
        backgroundColor: palette.m3.tileAccentC.iconBackground,
        color: palette.m3.tileAccentC.text,
        flexShrink: 0,
        minWidth: 0,
        padding: theme.spacing(0.375, 1.5),
        '&:hover': { opacity: 0.9 },
    };
});
