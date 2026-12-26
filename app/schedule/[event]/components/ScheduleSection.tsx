// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Divider from '@mui/material/Divider';
import MuiLink from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { ScheduleList, type ScheduleListVariant } from './ScheduleList';

interface ScheduleSectionProps {
    actionLabel?: string;
    href?: string;
    muted?: boolean;
    showPastDivider?: boolean;
    title: React.ReactNode;
    variant?: ScheduleListVariant;
}

/**
 * Frameless section header rendered above a `<ScheduleList>`, optionally linking to a detail page.
 */
function SectionHeader(props: {
    actionLabel?: string;
    href?: string;
    muted?: boolean;
    title: React.ReactNode;
}) {
    const { actionLabel, href, muted = false, title } = props;

    const content = (
        <Stack direction="row" spacing={1} sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: '1.25rem',
            minWidth: 0,
            px: 0.5,
        }}>
            <Typography
                color={muted ? 'textDisabled' : 'textSecondary'}
                component="h2"
                noWrap
                variant="overline">
                {title}
            </Typography>
            { !!href &&
                <Stack direction="row"
                       sx={{ alignItems: 'center', color: 'text.secondary', flexShrink: 0 }}>
                    { !!actionLabel &&
                        <Typography color="inherit" sx={{ lineHeight: 1.5 }} variant="caption">
                            {actionLabel}
                        </Typography> }
                    <ChevronRightIcon fontSize="small" sx={{ ml: -0.5, mr: -0.75 }} />
                </Stack> }
        </Stack>
    );

    if (!href)
        return content;

    return (
        <MuiLink color="inherit" component={Link} href={href} underline="none"
                 sx={{ WebkitTapHighlightColor: 'transparent', display: 'block' }}>
            {content}
        </MuiLink>
    );
}

/** Groups a `<SectionHeader>` and its `<ScheduleList>` with consistent vertical spacing. */
export function ScheduleSection(props: React.PropsWithChildren<ScheduleSectionProps>) {
    const { actionLabel, children, href, muted, showPastDivider, title, variant } = props;

    return (
        <>
            { showPastDivider && <Divider /> }
            <Stack spacing={0.75} useFlexGap>
                <SectionHeader actionLabel={actionLabel} href={href} muted={muted} title={title} />
                <ScheduleList muted={muted} variant={variant}>{children}</ScheduleList>
            </Stack>
        </>
    );
}
