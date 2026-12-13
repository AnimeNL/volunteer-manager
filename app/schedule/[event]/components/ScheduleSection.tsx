// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Divider from '@mui/material/Divider';
import MuiLink from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { ScheduleListVariant } from './ScheduleListContext';
import { ScheduleList } from './ScheduleList';

/**
 * Props accepted by the `<ScheduleSection>` component.
 */
interface ScheduleSectionProps {
    actionLabel?: string;
    href?: string;
    muted?: boolean;
    showPastDivider?: boolean;
    title: React.ReactNode;
    variant?: ScheduleListVariant;
}

/**
 * Frameless section header rendered directly on the content sheet above a `<ScheduleList>`. Can
 * optionally link through to a detail page with a right-aligned action label and chevron.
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
                component="h2"
                variant="overline"
                color={muted ? 'textDisabled' : 'textSecondary'}
                noWrap>
                {title}
            </Typography>
            { !!href &&
                <Stack direction="row" sx={{
                    alignItems: 'center',
                    color: 'text.secondary',
                    flexShrink: 0,
                }}>
                    { !!actionLabel &&
                        <Typography variant="caption" color="inherit" sx={{ lineHeight: 1.5 }}>
                            {actionLabel}
                        </Typography> }
                    <ChevronRightIcon fontSize="small" sx={{ ml: -0.5, mr: -0.75 }} />
                </Stack> }
        </Stack>
    );

    if (!href)
        return content;

    return (
        <MuiLink component={Link} href={href} color="inherit" underline="none"
                 sx={{ WebkitTapHighlightColor: 'transparent', display: 'block' }}>
            {content}
        </MuiLink>
    );
}

/**
 * Groups a `<SectionHeader>` and its `<ScheduleList>` with consistent vertical spacing.
 */
export function ScheduleSection(props: React.PropsWithChildren<ScheduleSectionProps>) {
    const { actionLabel, children, href, muted, showPastDivider, title, variant } = props;

    return (
        <>
            { showPastDivider && <Divider /> }
            <Stack spacing={0.75} useFlexGap>
                <SectionHeader actionLabel={actionLabel} href={href} muted={muted} title={title} />
                <ScheduleList muted={muted} variant={variant}>
                    {children}
                </ScheduleList>
            </Stack>
        </>
    );
}
