// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CheckIcon from '@mui/icons-material/Check';
import Collapse from '@mui/material/Collapse';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { PendingShiftSwap, ShiftSwapCandidate, ShiftSwapClash, ShiftSwapState }
    from './VolunteerDirectory';
import { ActionPillButton } from '../components/ActionPillButton';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { ShiftStatusBanner } from './ShiftStatusBanner';
import { toAbsoluteScheduleUrl, useShiftLinkShare } from './shareShiftLink';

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
    const { canWebShare, copied, copy, error, setCopied, setError, share } = useShiftLinkShare();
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
    const sharePayload = (url: string) => ({
        title: `Shift swap with ${targetFirstName}`,
        text: `Swap invite for ${title}${fullTime ? ` (${fullTime})` : ''}`,
        url,
    });

    return (
        <>
            <ActionPillButton
                disabled={!swapState.eligible}
                onClick={() => setOpen(true)}
                size="small"
                startIcon={ <SwapHorizIcon fontSize="small" /> }>
                Swap
            </ActionPillButton>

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
                                                            sx={{ minWidth: 0 }}
                                                            variant="subtitle2">
                                                            {candidate.title}
                                                        </Typography>
                                                        <Typography
                                                            color="textSecondary"
                                                            sx={{
                                                                flexShrink: 0,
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
                                        onClick={() => void share(sharePayload(absoluteSwapUrl))}
                                        startIcon={ <ShareOutlinedIcon fontSize="small" /> }
                                        variant="contained">
                                        Share
                                    </Button>
                                    <Button
                                        color="secondary"
                                        fullWidth
                                        onClick={() => void copy(absoluteSwapUrl)}
                                        startIcon={
                                            copied
                                                ? <CheckIcon fontSize="small" />
                                                : <ContentCopyOutlinedIcon fontSize="small" />
                                        }
                                        variant="contained">
                                        { copied ? 'Copied' : 'Copy link' }
                                    </Button>
                                </Stack> }
                            { !canWebShare &&
                                <Button
                                    fullWidth
                                    onClick={() => void copy(absoluteSwapUrl)}
                                    startIcon={
                                        copied
                                            ? <CheckIcon fontSize="small" />
                                            : <ContentCopyOutlinedIcon fontSize="small" />
                                    }
                                    variant="contained">
                                    { copied ? 'Copied' : 'Copy link' }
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
    const absoluteSwapUrl = toAbsoluteScheduleUrl(pendingSwap.swapUrl);

    return (
        <ShiftStatusBanner
            cancelError="Unable to cancel this swap invite."
            description={`Trading for ${pendingSwap.targetShiftLabel}. Until they accept, this ` +
                'shift is still yours.'}
            heading={`Swap invite pending with ${pendingSwap.targetName}`}
            icon={ <SwapHorizIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} /> }
            onCancel={() => cancelShiftSwap({ event: eventSlug, swapId: pendingSwap.swapId })}
            share={{
                copyText: absoluteSwapUrl,
                payload: {
                    title: `Shift swap with ${pendingSwap.targetName}`,
                    text: `Trading for ${pendingSwap.targetShiftLabel}`,
                    url: absoluteSwapUrl,
                },
            }}
            tone="accent" />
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
