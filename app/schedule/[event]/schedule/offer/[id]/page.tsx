// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound, redirect } from 'next/navigation';

import SwapHorizIcon from '@mui/icons-material/SwapHoriz';

import { Header } from '../../../components/Header';
import { Page } from '../../../components/Page';
import { ShiftOfferView } from './ShiftOfferView';
import { VolunteerDirectory } from '../../../volunteers/VolunteerDirectory';
import { createScheduleMetadataFn } from '../../../lib/generateScheduleMetadata';
import { getSchedulePath } from '../../../lib/navigationTypes';
import { parsePositiveId } from '../../../lib/format';
import { requireScheduleAccess } from '../../../lib/access';

/**
 * Unified shift offer and teammate swap chooser page for an eligible future shift on the
 * signed-in volunteer's schedule.
 */
export default async function ScheduleShiftOfferPage(
    props: PageProps<'/schedule/[event]/schedule/offer/[id]'>)
{
    const { event: eventSlug, id } = await props.params;
    const assignmentId = parsePositiveId(id);
    if (!assignmentId)
        notFound();

    const scheduleContext = await requireScheduleAccess(eventSlug);
    const result = await new VolunteerDirectory(scheduleContext).getShiftOfferData(assignmentId);
    if (!result)
        notFound();

    if (result.status === 'active-state')
        redirect(`${getSchedulePath(eventSlug, '/schedule')}?shift=${assignmentId}`);

    const { data } = result;

    return (
        <Page
            header={
                <Header
                    description={`${data.title} · ${data.fullTime}`}
                    icon={ <SwapHorizIcon /> }
                    parent={{
                        href: getSchedulePath(eventSlug, '/schedule'),
                        label: 'Schedule',
                    }}
                    title="Offer shift" />
            }>
            <ShiftOfferView data={data} eventSlug={eventSlug} />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Offer shift', { event: 'event' });
