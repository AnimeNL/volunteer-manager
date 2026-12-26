// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { CachedEvent, CachedVendorShift } from '@lib/cache';
import type { VendorScheduleTimeline } from './vendorScheduleTimeline';
import type { VendorTeam } from '@lib/database';
import { Cache } from '@lib/cache';
import { buildVendorScheduleTimeline } from './vendorScheduleTimeline';
import db, { tVendors, tVendorsSchedule } from '@lib/database';

interface VendorTeamOverview {
    activeNames: string[];
    hasSchedule: boolean;
}

interface VendorSearchMember {
    id: number;
    name: string;
    team: VendorTeam;
}

/**
 * Loads and projects scheduled vendor shifts for First Aid and Security teams.
 */
export class VendorSchedule {
    static readonly #loadShifts = cache(
        async (eventId: number): Promise<CachedVendorShift[]> => {
            const shifts =
                await Cache.getInstance('VolunteerPortal').getOrInsert<CachedVendorShift[]>(
                    { eventId, type: 'vendors' },
                    async () =>
                        await db.selectFrom(tVendorsSchedule)
                            .innerJoin(tVendors)
                                .on(tVendors.vendorId.equals(tVendorsSchedule.vendorId)
                                    .and(tVendors.eventId.equals(eventId))
                                    .and(tVendors.vendorVisible.equals(true)))
                            .where(tVendorsSchedule.vendorsScheduleDeleted.isNull())
                            .select({
                                vendorId: tVendors.vendorId,
                                type: tVendors.vendorTeam,
                                firstName: tVendors.vendorFirstName,
                                lastName: tVendors.vendorLastName,
                                start: tVendorsSchedule.vendorsScheduleStart,
                                end: tVendorsSchedule.vendorsScheduleEnd,
                            })
                            .executeSelectMany());

            return shifts ?? [];
        });

    readonly #event: Pick<CachedEvent, 'endTime' | 'id' | 'startTime' | 'timeZone'>;

    constructor(event: Pick<CachedEvent, 'endTime' | 'id' | 'startTime' | 'timeZone'>) {
        this.#event = event;
    }

    /**
     * Computes active vendor names and schedule presence for all requested `teams` in a single
     * pass over the cached vendor shifts.
     */
    async getTeamsOverview(
        teams: readonly VendorTeam[],
        currentTime: Temporal.ZonedDateTime): Promise<Map<VendorTeam, VendorTeamOverview>>
    {
        const shifts = await VendorSchedule.#loadShifts(this.#event.id);
        const nowMs = currentTime.epochMilliseconds;
        const stateByTeam = new Map(teams.map(team =>
            [ team, { active: new Map<number, string>(), hasSchedule: false } ]));

        for (const shift of shifts) {
            const state = stateByTeam.get(shift.type);
            if (!state)
                continue;

            state.hasSchedule = true;
            if (shift.start.epochMilliseconds <= nowMs && shift.end.epochMilliseconds > nowMs)
                state.active.set(shift.vendorId, shift.firstName);
        }

        return new Map(teams.map(team => {
            const state = stateByTeam.get(team)!;
            return [ team, {
                activeNames: [ ...state.active.values() ]
                    .sort((lhs, rhs) => lhs.localeCompare(rhs)),
                hasSchedule: state.hasSchedule,
            } ];
        }));
    }

    /**
     * Returns vendor team availability, deduplicated staff members, and the underlying cache array
     * reference for search index construction and ETag derivation.
     */
    async getSearchData(): Promise<{
        cacheKey: readonly CachedVendorShift[];
        hasFirstAid: boolean;
        hasSecurity: boolean;
        members: VendorSearchMember[];
    }> {
        const shifts = await VendorSchedule.#loadShifts(this.#event.id);
        const membersById = new Map<number, VendorSearchMember>();
        let hasFirstAid = false;
        let hasSecurity = false;

        for (const shift of shifts) {
            if (shift.type === 'first-aid')
                hasFirstAid = true;
            else if (shift.type === 'security')
                hasSecurity = true;

            if (!membersById.has(shift.vendorId)) {
                membersById.set(shift.vendorId, {
                    id: shift.vendorId,
                    name: `${shift.firstName} ${shift.lastName}`.trim(),
                    team: shift.type,
                });
            }
        }

        const members = [ ...membersById.values() ].sort(
            (lhs, rhs) => lhs.name.localeCompare(rhs.name));

        return { cacheKey: shifts, hasFirstAid, hasSecurity, members };
    }

    /**
     * Returns the projected swimlane timeline for `team`, or `undefined` when no shifts exist.
     */
    async getTeamTimeline(
        team: VendorTeam,
        currentTime: Temporal.ZonedDateTime): Promise<VendorScheduleTimeline | undefined>
    {
        const shifts = (await VendorSchedule.#loadShifts(this.#event.id))
            .filter(shift => shift.type === team);
        if (!shifts.length)
            return undefined;

        return buildVendorScheduleTimeline(this.#event, shifts, currentTime);
    }
}
