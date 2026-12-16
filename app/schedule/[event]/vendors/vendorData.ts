// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { CachedEvent, CachedVendorShift } from '@lib/cache';
import type { VendorTeam } from '@lib/database';
import { Cache } from '@lib/cache';
import db, { tVendors, tVendorsSchedule } from '@lib/database';

/**
 * Serializable representation of a scheduled vendor team member for calendar display.
 */
export interface VendorScheduleMember {
    id: number;
    name: string;
}

/**
 * Serializable representation of a single scheduled vendor shift for calendar display.
 */
export interface VendorScheduleShift {
    end: string;
    id: string;
    start: string;
    vendorId: number;
}

/**
 * Full schedule for a vendor team, containing its scheduled members and their shifts.
 */
interface VendorScheduleData {
    shifts: VendorScheduleShift[];
    vendors: VendorScheduleMember[];
}

/**
 * Loads all scheduled shifts for visible vendors in `eventId`, backed by the permanent
 * `VolunteerPortal` cache and deduplicated per request with React's `cache()`.
 */
const loadVendorShifts = cache(
    async (eventId: number): Promise<CachedVendorShift[]> => {
        const shifts = await Cache.getInstance('VolunteerPortal').getOrInsert<CachedVendorShift[]>(
            { eventId, type: 'vendors' },
            async () =>
                await db.selectFrom(tVendorsSchedule)
                    .innerJoin(tVendors)
                        .on(tVendors.vendorId.equals(tVendorsSchedule.vendorId))
                            .and(tVendors.eventId.equals(eventId))
                            .and(tVendors.vendorVisible.equals(/* true= */ 1))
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

/**
 * Per-team active vendor summary and schedule presence computed in a single pass.
 */
interface VendorTeamOverview {
    activeNames: string[];
    hasSchedule: boolean;
}

/**
 * Computes active vendor names and schedule presence for all requested `teams` in a single pass
 * over the cached vendor shifts for `event`.
 */
export async function getVendorTeamsOverview(
    event: Pick<CachedEvent, 'id'>,
    teams: readonly VendorTeam[],
    currentTime: Temporal.ZonedDateTime): Promise<Map<VendorTeam, VendorTeamOverview>>
{
    const shifts = await loadVendorShifts(event.id);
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
 * Deduplicated vendor staff member projected for schedule search.
 */
interface VendorSearchMember {
    id: number;
    name: string;
    team: VendorTeam;
}

/**
 * Returns vendor team availability, deduplicated staff members, and the underlying cache array
 * reference for search index construction and ETag derivation.
 */
export async function getVendorSearchData(event: Pick<CachedEvent, 'id'>): Promise<{
    cacheKey: readonly CachedVendorShift[];
    hasFirstAid: boolean;
    hasSecurity: boolean;
    members: VendorSearchMember[];
}> {
    const shifts = await loadVendorShifts(event.id);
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
 * Returns whether `team` has at least one scheduled shift in `event`.
 */
export async function hasVendorSchedule(
    event: Pick<CachedEvent, 'id'>,
    team: VendorTeam): Promise<boolean>
{
    const shifts = await loadVendorShifts(event.id);
    return shifts.some(shift => shift.type === team);
}

/**
 * Returns the full serializable schedule for `team` in `event`, including all scheduled vendors
 * (with full names, sorted alphabetically) and their shifts (sorted chronologically as ISO instant
 * strings).
 */
export async function getVendorSchedule(
    event: Pick<CachedEvent, 'id'>,
    team: VendorTeam): Promise<VendorScheduleData>
{
    const allShifts = await loadVendorShifts(event.id);
    const teamShifts = allShifts.filter(shift => shift.type === team);
    if (!teamShifts.length)
        return { shifts: [], vendors: [] };

    const vendorsById = new Map<number, string>();
    for (const shift of teamShifts) {
        if (!vendorsById.has(shift.vendorId))
            vendorsById.set(shift.vendorId, `${shift.firstName} ${shift.lastName}`.trim());
    }

    const vendors: VendorScheduleMember[] = [ ...vendorsById.entries() ]
        .map(([ id, name ]) => ({ id, name }))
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
