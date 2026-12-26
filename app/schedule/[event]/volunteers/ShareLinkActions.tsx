// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CheckIcon from '@mui/icons-material/Check';
import Collapse from '@mui/material/Collapse';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import Stack from '@mui/material/Stack';

import { useShiftLinkShare } from './shareShiftLink';

/**
 * Resolves a relative schedule URL against `window.location.origin` so shared and copied links
 * are always absolute even when a team domain is not configured.
 */
export function toAbsoluteScheduleUrl(urlOrPath: string): string {
    if (urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://'))
        return urlOrPath;

    if (typeof window !== 'undefined')
        return new URL(urlOrPath, window.location.origin).toString();

    return urlOrPath;
}

/**
 * Props accepted by `<ShareLinkActions>`.
 */
interface ShareLinkActionsProps {
    copyText?: string;
    extraAction?: React.ReactNode;
    fullWidth?: boolean;
    sharePayload: { text?: string; title: string; url: string };
}

/**
 * Shared Share + Copy link action bar with clipboard/share error feedback.
 */
export function ShareLinkActions(props: ShareLinkActionsProps) {
    const { copyText, extraAction, fullWidth = false, sharePayload } = props;
    const { canWebShare, copied, copy, error, setError, share } = useShiftLinkShare();
    const absoluteUrl = toAbsoluteScheduleUrl(sharePayload.url);
    const resolvedPayload = { ...sharePayload, url: absoluteUrl };

    return (
        <Stack spacing={1.25}>
            <Stack
                direction="row"
                spacing={1}
                sx={fullWidth ? undefined : { flexWrap: 'wrap' }}
                useFlexGap>
                { canWebShare &&
                    <Button
                        fullWidth={fullWidth}
                        onClick={() => void share(resolvedPayload)}
                        startIcon={ <ShareOutlinedIcon fontSize="small" /> }
                        variant="contained">
                        Share
                    </Button> }
                <Button
                    color={canWebShare ? 'secondary' : 'primary'}
                    fullWidth={fullWidth}
                    onClick={() => void copy(copyText ?? absoluteUrl)}
                    startIcon={
                        copied
                            ? <CheckIcon fontSize="small" />
                            : <ContentCopyOutlinedIcon fontSize="small" />
                    }
                    variant="contained">
                    { copied ? 'Copied' : 'Copy link' }
                </Button>
                {extraAction}
            </Stack>
            <Collapse in={!!error} unmountOnExit>
                <Alert severity="error" onClose={() => setError(undefined)}>
                    {error}
                </Alert>
            </Collapse>
        </Stack>
    );
}
