// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ScheduleListRowState } from '../components/ScheduleListContext';
import { ScheduleListRow } from '../components/ScheduleList';
import { AdultsOnlyStatusBadge, FavouriteStatusIcon, HiddenStatusIcon,
    TicketedStatusIcon } from '../components/ScheduleRowPrimitives';
import { getSchedulePath } from '../lib/navigationTypes';

/**
 * Props accepted by the `<ProgramActivityRow>` component.
 */
interface ProgramActivityRowProps {
    activityId: number;
    adultsOnly?: boolean;
    eventSlug: string;
    favourited: boolean;
    hidden: boolean;
    progress?: number;
    state: ScheduleListRowState;
    subtitle?: string;
    ticketed: boolean;
    time: string;
    title: string;
}

/**
 * Shared programme activity row rendered on area and location schedule pages.
 */
export function ProgramActivityRow(props: ProgramActivityRowProps) {
    const {
        activityId,
        adultsOnly,
        eventSlug,
        favourited,
        hidden,
        progress,
        state,
        subtitle,
        ticketed,
        time,
        title,
    } = props;

    return (
        <ScheduleListRow
            badge={hidden ? <HiddenStatusIcon state={state} /> : undefined}
            chevron
            href={getSchedulePath(eventSlug, `/events/${activityId}`)}
            progress={progress}
            state={state}
            striped={hidden}
            subtitle={subtitle}
            title={title}
            trailing={time}
            trailingAdornment={(favourited || adultsOnly || ticketed)
                ? <>
                    { favourited && <FavouriteStatusIcon state={state} /> }
                    { adultsOnly && <AdultsOnlyStatusBadge state={state} /> }
                    { ticketed && <TicketedStatusIcon state={state} /> }
                </>
                : undefined} />
    );
}
