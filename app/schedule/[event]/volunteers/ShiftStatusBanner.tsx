// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import Collapse from '@mui/material/Collapse';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ServerActionResult } from '@lib/serverAction';
import { ConfirmActionButton } from '../components/ConfirmActionButton';
import { mixColor } from '../lib/scheduleStyles';
import { toAbsoluteScheduleUrl } from './ShareLinkActions';
import { useShiftLinkShare } from './shareShiftLink';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

type ShiftStatusBannerTone = 'accent' | 'warning';

/**
 * Props accepted by `<ShiftStatusBanner>`.
 */
interface ShiftStatusBannerProps {
    cancelConfirm: {
        confirmLabel: string;
        description: React.ReactNode;
        title: string;
    };
    cancelToast?: { key?: string; message: string };
    description: string;
    heading: string;
    icon: React.ReactNode;
    onCancel: () => Promise<ServerActionResult>;
    share?: {
        copyPrefix?: string;
        errorMessage?: string;
        text?: string;
        title: string;
        url: string;
    };
    tone: ShiftStatusBannerTone;
}

/**
 * Shared tonal status banner rendered inside a volunteer's shift details for pending/approved
 * shift offers and pending outgoing swap invites.
 */
export function ShiftStatusBanner(props: ShiftStatusBannerProps) {
    const {
        cancelConfirm, cancelToast, description, heading, icon, onCancel, share, tone,
    } = props;

    const { canWebShare, copied, copy, error, setError, share: shareLink } = useShiftLinkShare();
    const absoluteUrl = share ? toAbsoluteScheduleUrl(share.url) : undefined;
    const copyText = share && absoluteUrl
        ? (share.copyPrefix ? `${share.copyPrefix} ${absoluteUrl}` : absoluteUrl)
        : undefined;

    return (
        <Stack spacing={1}>
            <BannerRoot spacing={1} tone={tone}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start', minWidth: 0 }}>
                    {icon}
                    <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                        <Typography color="inherit" sx={{ fontWeight: 600 }} variant="caption">
                            {heading}
                        </Typography>
                        <Typography
                            color="inherit"
                            sx={{ opacity: 0.9 }}
                            variant="caption">
                            {description}
                        </Typography>
                    </Stack>
                </Stack>
                <Stack direction="row" spacing={1} useFlexGap sx={{
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    pl: { sm: 3.75 },
                }}>
                    { !!share && !!absoluteUrl && canWebShare &&
                        <BannerButton
                            onClick={() => void shareLink(
                                { text: share.text, title: share.title, url: absoluteUrl },
                                share.errorMessage)}
                            size="small"
                            startIcon={ <ShareOutlinedIcon fontSize="inherit" /> }
                            tone={tone}>
                            Share
                        </BannerButton> }
                    { !!copyText &&
                        <BannerButton
                            onClick={() => void copy(copyText)}
                            size="small"
                            tone={tone}>
                            { copied ? 'Copied' : 'Copy link' }
                        </BannerButton> }
                    <ConfirmActionButton
                        action={onCancel}
                        confirmColor="error"
                        confirmLabel={cancelConfirm.confirmLabel}
                        icon={ <CancelOutlinedIcon fontSize="small" /> }
                        iconTone="error"
                        label="Cancel"
                        renderTrigger={onClick => (
                            <BannerButton
                                onClick={onClick}
                                size="small"
                                sx={{ ml: { sm: 'auto' } }}
                                tone={tone}>
                                Cancel
                            </BannerButton>
                        )}
                        successToast={cancelToast}
                        title={cancelConfirm.title}>
                        <Typography color="textSecondary" variant="body2">
                            {cancelConfirm.description}
                        </Typography>
                    </ConfirmActionButton>
                </Stack>
            </BannerRoot>
            <Collapse in={!!error} unmountOnExit>
                <Alert severity="error" onClose={() => setError(undefined)}>
                    {error}
                </Alert>
            </Collapse>
        </Stack>
    );
}

const BannerRoot = styled(Stack, {
    shouldForwardProp: prop => prop !== 'tone',
})<{ tone: ShiftStatusBannerTone }>(({ theme, tone }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: tone === 'warning'
            ? mixColor(palette.warning.main, 14, palette.m3.sheet)
            : palette.m3.tileAccentC.background,
        borderRadius: kIconBadgeSmBorderRadiusPx,
        color: tone === 'warning' ? palette.warning.main : palette.m3.tileAccentC.text,
        padding: theme.spacing(1.25, 1.5),
    };
});

const BannerButton = styled(Button, {
    shouldForwardProp: prop => prop !== 'tone',
})<{ tone: ShiftStatusBannerTone }>(({ theme, tone }) => {
    const palette = (theme.vars || theme).palette;
    return {
        ...theme.typography.caption,
        backgroundColor: tone === 'warning'
            ? mixColor(palette.warning.main, 22)
            : palette.m3.tileAccentC.iconBackground,
        color: tone === 'warning' ? palette.warning.main : palette.m3.tileAccentC.text,
        flexShrink: 0,
        minWidth: 0,
        padding: theme.spacing(0.375, 1.5),
        '&:hover': tone === 'warning'
            ? { backgroundColor: mixColor(palette.warning.main, 32) }
            : { opacity: 0.9 },
        [theme.breakpoints.down('sm')]: {
            flex: 1,
        },
    };
});
