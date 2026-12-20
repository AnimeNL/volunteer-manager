// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import Alert from '@mui/material/Alert';
import Grid from '@mui/material/Grid';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';

import type { Column, ExtractRowModel } from '@app/admin/components/DataTable';
import { DataTable, createDataSource, withContext, withRowModel }
    from '@app/admin/components/DataTable';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { ShiftOfferRequestCard, type ShiftOfferRequest } from './ShiftOfferRequestCard';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { formatDate } from '@lib/Temporal';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { tRoles, tSchedule, tScheduleSwaps, tShifts, tShiftsCategories, tStorage, tUsers,
    tUsersEvents } from '@lib/database';

import { kEventTransformer, kTeamTransformer } from '@app/admin/components/DataTable';
import { kScheduleSwapStatus } from '@lib/database';

const kSwapContext = withContext({
    event: kEventTransformer,
    team: kTeamTransformer,
});

const kSwapRowModel = withRowModel({
    id: z.number(),
    date: z.string(),
    status: z.string(),
    requester: z.object({
        id: z.number(),
        name: z.string(),
    }),
    target: z.object({
        id: z.number(),
        name: z.string(),
    }),
    shifts: z.string(),
});

const swapsDataSource = createDataSource(
    'admin/event/team/schedule/swaps', kSwapContext, kSwapRowModel, {
        async authorize(_operation, props, context) {
            await requireAuthenticationWithEventAndTeam(
                props.authenticationContext, context.event.slug, context.team.slug, {
                    permission: 'volunteers.schedules',
                    operation: 'read',
                });
        },

        async list({ page, search }, _props, { event, team }) {
            const requesterUserJoin = tUsers.as('ruj');
            const targetUserJoin = tUsers.as('tuj');
            const requesterScheduleJoin = tSchedule.forUseInLeftJoinAs('rsj');
            const targetScheduleJoin = tSchedule.forUseInLeftJoinAs('tsj');
            const requesterShiftJoin = tShifts.forUseInLeftJoinAs('rshj');
            const targetShiftJoin = tShifts.forUseInLeftJoinAs('tshj');

            const searchFilter = search
                ? requesterUserJoin.name.containsInsensitive(search)
                    .or(targetUserJoin.name.containsInsensitive(search))
                    .or(requesterShiftJoin.shiftName.containsInsensitive(search))
                    .or(targetShiftJoin.shiftName.containsInsensitive(search))
                : undefined;

            const baseCondition = tScheduleSwaps.eventId.equals(event.id)
                .and(tScheduleSwaps.teamId.equals(team.id));

            const { count, data } = await db.selectFrom(tScheduleSwaps)
                .innerJoin(requesterUserJoin)
                    .on(requesterUserJoin.userId.equals(tScheduleSwaps.requesterUserId))
                .innerJoin(targetUserJoin)
                    .on(targetUserJoin.userId.equals(tScheduleSwaps.targetUserId))
                .leftJoin(requesterScheduleJoin)
                    .on(requesterScheduleJoin.scheduleId.equals(tScheduleSwaps.requesterScheduleId))
                .leftJoin(targetScheduleJoin)
                    .on(targetScheduleJoin.scheduleId.equals(tScheduleSwaps.targetScheduleId))
                .leftJoin(requesterShiftJoin)
                    .on(requesterShiftJoin.shiftId.equals(requesterScheduleJoin.shiftId))
                .leftJoin(targetShiftJoin)
                    .on(targetShiftJoin.shiftId.equals(targetScheduleJoin.shiftId))
                .where(searchFilter ? baseCondition.and(searchFilter) : baseCondition)
                .select({
                    id: tScheduleSwaps.swapId,
                    created: tScheduleSwaps.swapCreated,
                    resolved: tScheduleSwaps.swapResolved,
                    status: tScheduleSwaps.swapStatus,
                    requesterId: requesterUserJoin.userId,
                    requesterName: requesterUserJoin.name,
                    targetId: targetUserJoin.userId,
                    targetName: targetUserJoin.name,
                    requesterShift: requesterShiftJoin.shiftName,
                    requesterStart: requesterScheduleJoin.scheduleTimeStart,
                    targetShift: targetShiftJoin.shiftName,
                    targetStart: targetScheduleJoin.scheduleTimeStart,
                })
                .orderBy(tScheduleSwaps.swapCreated, 'desc')
                .limit(page.limit)
                .offset(page.offset)
                .executeSelectPage();

            const nowMs = Date.now();
            const formatPart = (name?: string, start?: Temporal.ZonedDateTime) => {
                const label = name ?? 'Shift';
                return start
                    ? `${label} (${formatDate(start.withTimeZone(event.timeZone), 'ddd HH:mm')})`
                    : label;
            };

            return {
                rowCount: count,
                rows: data.map(row => {
                    const expired = row.status === kScheduleSwapStatus.Pending && (
                        !row.requesterStart || !row.targetStart ||
                        row.requesterStart.epochMilliseconds <= nowMs ||
                        row.targetStart.epochMilliseconds <= nowMs
                    );

                    return {
                        id: row.id,
                        date: (row.resolved ?? row.created).toString(),
                        status: expired ? 'Expired' : row.status,
                        requester: { id: row.requesterId, name: row.requesterName },
                        target: { id: row.targetId, name: row.targetName },
                        shifts: `${formatPart(row.requesterShift, row.requesterStart)} ⇄ ` +
                            `${formatPart(row.targetShift, row.targetStart)}`,
                    };
                }),
            };
        },
    });

/**
 * Formats the duration between `start` and `end` as a compact human-readable label (e.g. "2h",
 * "2h 30m", or "45m").
 */
function formatDuration(start: Temporal.ZonedDateTime, end: Temporal.ZonedDateTime): string {
    const totalMinutes = Math.max(0, Math.round(end.since(start).total({ unit: 'minute' })));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours > 0 && minutes > 0)
        return `${hours}h ${minutes}m`;

    if (hours > 0)
        return `${hours}h`;

    return `${minutes}m`;
}

/**
 * Displays open shift offer requests for a team, allowing leads to approve, reject, or contact
 * volunteers via WhatsApp.
 */
export default async function EventTeamScheduleRequestsPage(
    props: PageProps<'/admin/events/[event]/[team]/schedule/requests'>)
{
    const { access, event, team } = await requireAuthenticationWithEventAndTeam(props, {
        permission: 'volunteers.schedules',
        operation: 'read',
    });

    if (!team.flags.enableScheduling)
        notFound();

    const readOnly =
        !access.can('volunteers.schedules', 'update', { event: event.slug, team: team.slug });

    const shiftsJoin = tShifts.forUseInLeftJoin();
    const shiftsCategoriesJoin = tShiftsCategories.forUseInLeftJoin();
    const storageJoin = tStorage.forUseInLeftJoin();

    const rows = await db.selectFrom(tSchedule)
        .innerJoin(tUsers)
            .on(tUsers.userId.equals(tSchedule.userId))
        .innerJoin(tUsersEvents)
            .on(tUsersEvents.userId.equals(tSchedule.userId)
                .and(tUsersEvents.eventId.equals(tSchedule.eventId))
                .and(tUsersEvents.teamId.equals(team.id)))
        .innerJoin(tRoles)
            .on(tRoles.roleId.equals(tUsersEvents.roleId))
        .leftJoin(storageJoin)
            .on(storageJoin.fileId.equals(tUsers.avatarId))
        .leftJoin(shiftsJoin)
            .on(shiftsJoin.shiftId.equals(tSchedule.shiftId)
                .and(shiftsJoin.shiftDeleted.isNull()))
        .leftJoin(shiftsCategoriesJoin)
            .on(shiftsCategoriesJoin.shiftCategoryId.equals(shiftsJoin.shiftCategoryId))
        .where(tSchedule.eventId.equals(event.id)
            .and(tSchedule.scheduleDeleted.isNull())
            .and(tSchedule.scheduleAvailable.equals(false))
            .and(tSchedule.scheduleOfferRequested.isNotNull()))
        .select({
            scheduleId: tSchedule.scheduleId,
            userId: tUsers.userId,
            name: tUsers.name,
            firstName: tUsers.displayName.valueWhenNull(tUsers.firstName),
            avatar: storageJoin.fileHash,
            phoneNumber: tUsers.phoneNumber,
            roleName: tRoles.roleName,
            shiftId: shiftsJoin.shiftId,
            shiftName: shiftsJoin.shiftName,
            shiftColour: shiftsJoin.shiftColour.valueWhenNull(
                shiftsCategoriesJoin.shiftCategoryColour),
            start: tSchedule.scheduleTimeStart,
            end: tSchedule.scheduleTimeEnd,
            offerRequested: tSchedule.scheduleOfferRequested,
        })
        .orderBy(tSchedule.scheduleTimeStart, 'asc')
        .orderBy(tSchedule.scheduleOfferRequested, 'asc')
        .executeSelectMany();

    const requests: ShiftOfferRequest[] = rows.map(row => {
        const start = row.start.withTimeZone(event.timeZone);
        const end = row.end.withTimeZone(event.timeZone);

        return {
            scheduleId: row.scheduleId,
            userId: row.userId,
            name: row.name,
            firstName: row.firstName,
            avatar: row.avatar,
            phoneNumber: row.phoneNumber,
            roleName: row.roleName,
            shiftId: row.shiftId,
            shiftName: row.shiftName ?? 'Unscheduled',
            shiftColour: row.shiftColour,
            dayLabel: formatDate(start, 'dddd, MMM D'),
            timeRange: `${formatDate(start, 'HH:mm')} – ${formatDate(end, 'HH:mm')}`,
            durationLabel: formatDuration(start, end),
            offerRequested: row.offerRequested!.toString(),
        };
    });

    return (
        <>
            <Section icon={ <SwapHorizIcon color="primary" /> }
                     title="Shift offer requests"
                     limited={readOnly}
                     breadcrumbs={[
                         { label: event.shortName, href: `/admin/events/${event.slug}` },
                         { label: team.title, href: `/admin/events/${event.slug}/${team.slug}` },
                         {
                             label: 'Schedule',
                             href: `/admin/events/${event.slug}/${team.slug}/schedule`,
                         },
                         { label: 'Shift offer requests' },
                     ]}>
                <SectionIntroduction>
                    Pending shift offer requests for the {team.name} during {event.shortName}.
                </SectionIntroduction>
            </Section>

            { !!readOnly &&
                <Alert severity="warning" variant="outlined">
                    Please ask your Staff member to add you to the scheduling team if you would like
                    to be able to approve or reject shift offer requests.
                </Alert> }

            { requests.length === 0 &&
                <Alert severity="success" variant="filled">
                    There are no open shift offer requests!
                </Alert> }

            { requests.length > 0 &&
                <Grid container spacing={1.5} sx={{ alignItems: 'stretch' }}>
                    { requests.map(request =>
                        <Grid key={request.scheduleId} size={{ xs: 12, md: 6 }}>
                            <ShiftOfferRequestCard
                                eventSlug={event.slug}
                                readOnly={readOnly}
                                request={request}
                                teamSlug={team.slug} />
                        </Grid>) }
                </Grid> }

            <Section icon={ <SwapHorizIcon color="primary" /> } title="Shift swaps">
                <SectionIntroduction>
                    Self-service shift swap invites created by {team.name} during {event.shortName}.
                </SectionIntroduction>
                <DataTable
                    columns={kSwapColumns}
                    context={{ event: event.slug, team: team.slug }}
                    defaultSort={{ field: 'date', sort: 'desc' }}
                    pageSize={10}
                    source={swapsDataSource}
                    subject="shift swap"
                    listViewProps={{
                        primaryField: 'shifts',
                        secondaryField: 'status',
                        dateField: 'date',
                        dateFieldFormat: 'YYYY-MM-DD HH:mm',
                    }} />
            </Section>
        </>
    );
}

const kSwapColumns: Column<ExtractRowModel<typeof swapsDataSource>>[] = [
    {
        field: 'status',
        headerName: 'Status',
        sortable: false,
        flex: 1,
    },
    {
        field: 'requester',
        headerName: 'Requester',
        sortable: false,
        flex: 1.5,
        template: 'account',
    },
    {
        field: 'target',
        headerName: 'Recipient',
        sortable: false,
        flex: 1.5,
        template: 'account',
    },
    {
        field: 'shifts',
        headerName: 'Shifts traded',
        sortable: false,
        flex: 3,
    },
    {
        field: 'date',
        headerName: 'Updated',
        sortable: false,
        width: 185,
        template: 'date',
        templateProps: {
            format: 'YYYY-MM-DD HH:mm',
        },
    },
];

export const generateMetadata =
    createGenerateMetadataFn('Shift offer requests', { team: 'team' }, { event: 'event' });
