// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';

import type { ScheduleListVariant } from './ScheduleListContext';
import { ScheduleList } from './ScheduleList';
import { SectionHeader } from './SectionHeader';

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
