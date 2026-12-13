// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ScheduleListRowState } from '../../components/ScheduleListContext';

/**
 * Maximum number of volunteer shifts shown initially in the focused event view.
 */
const kMaxFocusedVolunteers = 10;

/**
 * Display-ready volunteer shift entry for an event's scheduled volunteers section.
 */
export interface EventVolunteerShift {
    canViewVolunteer: boolean;
    endMs: number;
    id: number;
    isOwnTeam: boolean;
    name: string;
    progress?: number;
    startMs: number;
    state: ScheduleListRowState;
    teamColour?: string;
    time: string;
    userId: number;
}

/**
 * Result of selecting a focused or expanded slice of chronological event volunteer shifts.
 */
interface EventVolunteerWindow {
    hasOverflow: boolean;
    hiddenActive: number;
    hiddenEarlier: number;
    hiddenLater: number;
    totalHidden: number;
    visible: readonly EventVolunteerShift[];
}

/**
 * Sorts event volunteer shifts chronologically, breaking ties by end time, own-team membership,
 * volunteer name, and schedule ID for deterministic rendering.
 */
export function sortEventVolunteerShifts(
    shifts: readonly EventVolunteerShift[]): EventVolunteerShift[]
{
    return [ ...shifts ].sort((lhs, rhs) =>
        (lhs.startMs - rhs.startMs) ||
        (lhs.endMs - rhs.endMs) ||
        (Number(rhs.isOwnTeam) - Number(lhs.isOwnTeam)) ||
        lhs.name.localeCompare(rhs.name) ||
        (lhs.id - rhs.id));
}

/**
 * Selects up to `maxFocused` shift IDs in priority order: active own-team, active other teams,
 * upcoming soonest-first, then past most-recent-first.
 */
function selectFocusedIds(
    sortedShifts: readonly EventVolunteerShift[], maxFocused: number): Set<number>
{
    const activeOwn: EventVolunteerShift[] = [];
    const activeOther: EventVolunteerShift[] = [];
    const upcoming: EventVolunteerShift[] = [];
    const past: EventVolunteerShift[] = [];

    for (const shift of sortedShifts) {
        if (shift.state === 'active')
            (shift.isOwnTeam ? activeOwn : activeOther).push(shift);
        else if (shift.state === 'past')
            past.push(shift);
        else
            upcoming.push(shift);
    }

    past.sort((lhs, rhs) =>
        (rhs.endMs - lhs.endMs) ||
        (rhs.startMs - lhs.startMs) ||
        (Number(rhs.isOwnTeam) - Number(lhs.isOwnTeam)) ||
        lhs.name.localeCompare(rhs.name));

    const prioritized = [ ...activeOwn, ...activeOther, ...upcoming, ...past ];
    return new Set<number>(prioritized.slice(0, maxFocused).map(shift => shift.id));
}

/**
 * Selects up to `maxFocused` shifts in priority order and returns them in chronological order so
 * expanding reveals historic shifts above and future shifts below.
 */
export function selectEventVolunteerWindow(
    sortedShifts: readonly EventVolunteerShift[],
    expanded: boolean,
    maxFocused = kMaxFocusedVolunteers): EventVolunteerWindow
{
    const hasOverflow = sortedShifts.length > maxFocused;
    if (!hasOverflow || expanded) {
        return {
            hasOverflow,
            hiddenActive: 0,
            hiddenEarlier: 0,
            hiddenLater: 0,
            totalHidden: 0,
            visible: sortedShifts,
        };
    }

    const focusedIds = selectFocusedIds(sortedShifts, maxFocused);
    const visible: EventVolunteerShift[] = [];
    let firstIdx = -1;
    let lastIdx = -1;

    for (let index = 0; index < sortedShifts.length; index++) {
        const shift = sortedShifts[index];
        if (!focusedIds.has(shift.id))
            continue;

        if (firstIdx === -1)
            firstIdx = index;
        lastIdx = index;
        visible.push(shift);
    }

    let hiddenEarlier = 0;
    let hiddenLater = 0;
    let hiddenActive = 0;

    for (let index = 0; index < sortedShifts.length; index++) {
        const shift = sortedShifts[index];
        if (focusedIds.has(shift.id))
            continue;

        if (index < firstIdx)
            hiddenEarlier++;
        else if (index > lastIdx)
            hiddenLater++;
        else if (shift.state === 'active')
            hiddenActive++;
        else if (shift.state === 'past')
            hiddenEarlier++;
        else
            hiddenLater++;
    }

    return {
        hasOverflow: true,
        hiddenActive,
        hiddenEarlier,
        hiddenLater,
        totalHidden: sortedShifts.length - visible.length,
        visible,
    };
}
