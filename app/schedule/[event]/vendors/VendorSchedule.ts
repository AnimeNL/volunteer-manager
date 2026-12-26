// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { CachedEvent, CachedVendorShift } from '@lib/cache';
import type { VendorTeam } from '@lib/database';
import { Cache } from '@lib/cache';
import db, { tVendors, tVendorsSchedule } from '@lib/database';

/**
 * Serialisable representation of a scheduled vendor team member for calendar display.
 */
export interface VendorScheduleMember {
    firstName: string;
    id: number;
    name: string;
}

/**
 * Serialisable representation of a single scheduled vendor shift for calendar display.
 */
export interface VendorScheduleShift {
    end: string;
    id: string;
    start: string;
    vendorId: number;
}

interface VendorScheduleData {
    shifts: VendorScheduleShift[];
    vendors: VendorScheduleMember[];
}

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

    readonly #event: Pick<CachedEvent, 'id'>;

    constructor(event: Pick<CachedEvent, 'id'>) {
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
        const activeByTeam = new Map<VendorTeam, Map<number, string>>();
        const hasScheduleByTeam = new Map<VendorTeam, boolean>();

        for (const team of teams) {
            activeByTeam.set(team, new Map());
            hasScheduleByTeam.set(team, false);
        }

        for (const shift of shifts) {
            const activeMap = activeByTeam.get(shift.type);
            if (!activeMap)
                continue;

            hasScheduleByTeam.set(shift.type, true);
            if (shift.start.epochMilliseconds <= nowMs && shift.end.epochMilliseconds > nowMs)
                activeMap.set(shift.vendorId, shift.firstName);
        }

        const result = new Map<VendorTeam, VendorTeamOverview>();
        for (const team of teams) {
            const activeNames = [ ...(activeByTeam.get(team)?.values() ?? []) ]
                .sort((lhs, rhs) => lhs.localeCompare(rhs));
            result.set(team, { activeNames, hasSchedule: hasScheduleByTeam.get(team) ?? false });
        }

        return result;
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
     * Returns the full serialisable schedule for `team`, including all scheduled vendors (with full
     * names, sorted alphabetically) and their shifts (sorted chronologically as ISO instant
     * strings).
     */
    async getTeamSchedule(team: VendorTeam): Promise<VendorScheduleData> {
        const allShifts = await VendorSchedule.#loadShifts(this.#event.id);
        const teamShifts = allShifts.filter(shift => shift.type === team);
        if (!teamShifts.length)
            return { shifts: [], vendors: [] };

        const vendorsById = new Map<number, { firstName: string; name: string }>();
        for (const shift of teamShifts) {
            if (!vendorsById.has(shift.vendorId)) {
                vendorsById.set(shift.vendorId, {
                    firstName: shift.firstName,
                    name: `${shift.firstName} ${shift.lastName}`.trim(),
                });
            }
        }

        const vendors: VendorScheduleMember[] = [ ...vendorsById.entries() ]
            .map(([ id, member ]) => ({ firstName: member.firstName, id, name: member.name }))
            .sort((lhs, rhs) => lhs.name.localeCompare(rhs.name));

        const sortedShifts = [ ...teamShifts ].sort((lhs, rhs) =>
            Temporal.ZonedDateTime.compare(lhs.start, rhs.start) ||
            Temporal.ZonedDateTime.compare(lhs.end, rhs.end) ||
            lhs.vendorId - rhs.vendorId);

        const shifts: VendorScheduleShift[] = sortedShifts.map((shift, index) => ({
            end: shift.end.toInstant().toString(),
            id: `${shift.vendorId}:${shift.start.epochMilliseconds}:${index}`,
            start: shift.start.toInstant().toString(),
            vendorId: shift.vendorId,
        }));

        return { shifts, vendors };
    }
}
