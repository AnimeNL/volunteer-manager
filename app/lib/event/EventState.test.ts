// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache';
import type { EventStateDataSource } from './EventStateLoader';
import { Cache, invalidateCache } from '@lib/cache';
import { EventStateStore } from './EventStateStore';

import { kActivityType } from '@lib/database/Types';

const kTimeZone = 'Europe/Amsterdam';

function zdt(iso: string): Temporal.ZonedDateTime {
    return Temporal.ZonedDateTime.from(`${iso}[${kTimeZone}]`);
}

function ms(iso: string): number {
    return zdt(iso).epochMilliseconds;
}

function createMockEvent(id = 42, festivalId = 9001): CachedEvent {
    return {
        id,
        slug: '2026',
        name: 'AnimeCon 2026',
        shortName: 'AnimeCon 2026',
        published: true,
        startTime: zdt('2026-06-12T12:00:00+02:00'),
        endTime: zdt('2026-06-14T18:00:00+02:00'),
        timeZone: kTimeZone,
        flags: {
            enableBuildUp: false,
            enableHotel: false,
            enableRefunds: false,
            enableTearDown: false,
            enableTraining: false,
        },
        integrations: {
            anPlanFestivalId: festivalId,
        },
    };
}

function createSpyLoaders() {
    let shiftTitle = 'Entrance';
    let assignmentEnd = ms('2026-06-13T16:00:00+02:00');
    let volunteerName = 'John Doe';

    const counts = {
        boundaryHours: 0,
        program: 0,
        teams: 0,
        volunteers: 0,
        singleVolunteer: 0,
        shifts: 0,
        schedule: 0,
    };

    const loaders: EventStateDataSource = {
        loadBoundaryHours: async () => {
            counts.boundaryHours++;
            return { beforeStart: 4, afterEnd: 2 };
        },
        loadProgram: async () => {
            counts.program++;
            return {
                areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
                locations: [
                    { id: 10, areaId: 1, name: 'Main Entrance', type: kActivityType.Program },
                ],
                activities: [
                    {
                        id: 100,
                        title: 'Entrance Control',
                        type: kActivityType.Program,
                        visible: true,
                    },
                ],
                timeslots: [
                    {
                        id: 1000,
                        activityId: 100,
                        locationId: 10,
                        startMs: ms('2026-06-13T12:00:00+02:00'),
                        endMs: ms('2026-06-13T18:00:00+02:00'),
                    },
                ],
            };
        },
        loadTeams: async () => {
            counts.teams++;
            return {
                teams: [
                    {
                        id: 5,
                        slug: 'stewards',
                        name: 'Stewards',
                        title: 'Stewards',
                        colourLight: '#689f38',
                        colourDark: '#8bc34a',
                        enableDutyBook: true,
                        enableScheduling: true,
                    },
                ],
                roles: [ { id: 1, name: 'Steward', order: 1, isLeader: false } ],
            };
        },
        loadVolunteers: async () => {
            counts.volunteers++;
            return {
                volunteers: [
                    {
                        id: 7,
                        name: volunteerName,
                        firstName: volunteerName.split(' ')[0],
                        participations: [ { teamId: 5, roleId: 1 } ],
                        availability: {
                            preferenceTimingStart: 10,
                            preferenceTimingEnd: 22,
                            exceptions: [],
                            requestedTimeslotIds: [],
                        },
                    },
                ],
            };
        },
        loadSingleVolunteer: async (_eventId, userId) => {
            counts.singleVolunteer++;
            if (userId !== 7)
                return undefined;

            return {
                id: 7,
                name: volunteerName,
                firstName: volunteerName.split(' ')[0],
                participations: [ { teamId: 5, roleId: 1 } ],
                availability: {
                    preferenceTimingStart: 10,
                    preferenceTimingEnd: 22,
                    exceptions: [],
                    requestedTimeslotIds: [],
                },
            };
        },
        loadShifts: async () => {
            counts.shifts++;
            return {
                shifts: [
                    {
                        id: 1,
                        teamId: 5,
                        categoryId: 1,
                        categoryName: 'Stewarding',
                        countsContribution: true,
                        name: shiftTitle,
                        excitement: 0.5,
                        activityId: 100,
                    },
                ],
            };
        },
        loadSchedule: async () => {
            counts.schedule++;
            return {
                assignments: [
                    {
                        id: 501,
                        shiftId: 1,
                        userId: 7,
                        startMs: ms('2026-06-13T14:00:00+02:00'),
                        endMs: assignmentEnd,
                    },
                ],
            };
        },
    };

    return {
        counts,
        loaders,
        setShiftTitle: (next: string) => { shiftTitle = next; },
        setAssignmentEnd: (next: number) => { assignmentEnd = next; },
        setVolunteerName: (next: string) => { volunteerName = next; },
    };
}

describe('EventState', () => {
    beforeEach(() => {
        Cache.getInstance('EventState').clear();
    });

    it('caches permanently, coalesces concurrent loads, and serves state.at(time)', async () => {
        const event = createMockEvent();
        const { counts, loaders } = createSpyLoaders();
        const store = new EventStateStore(loaders);

        const [ first, second ] = await Promise.all([
            store.get(event),
            store.get(event),
        ]);

        expect(first).toBeDefined();
        expect(first).toBe(second);
        expect(counts).toEqual({
            boundaryHours: 1,
            program: 1,
            teams: 1,
            volunteers: 1,
            singleVolunteer: 0,
            shifts: 1,
            schedule: 1,
        });

        const snapshot = first!.at(zdt('2026-06-13T14:50:00+02:00'));
        expect(snapshot.activeTimeslots({ areaId: 1 }).map(slot => slot.id)).toEqual([ 1000 ]);
        expect(snapshot.volunteer(7)?.status).toBe('on-shift');
        expect(snapshot.volunteer(7)?.activeShift?.name).toBe('Entrance');
        expect(snapshot.nextTransition()).toBe(ms('2026-06-13T16:00:00+02:00'));

        // Cache diagnostics byte size should reflect actual data rather than "{}" (2 bytes).
        const metadata = Cache.getInstance('EventState').getMetadata(event.id);
        expect(metadata?.bytes).toBeGreaterThan(500);
    });

    it('supports lazy slice-level and single-volunteer partial invalidation', async () => {
        const event = createMockEvent();
        const { counts, loaders, setAssignmentEnd, setShiftTitle, setVolunteerName } =
            createSpyLoaders();
        const store = new EventStateStore(loaders);

        await store.get(event);

        // (1) Schedule-only invalidation reloads ONLY `schedule`.
        setAssignmentEnd(ms('2026-06-13T17:00:00+02:00'));
        invalidateCache('event.schedule', { eventId: event.id });

        const afterSchedule = (await store.get(event))!;
        expect(counts.schedule).toBe(2);
        expect(counts.program).toBe(1);
        expect(counts.volunteers).toBe(1);
        expect(counts.shifts).toBe(1);
        expect(afterSchedule.at(zdt('2026-06-13T16:30:00+02:00')).volunteer(7)?.status)
            .toBe('on-shift');

        // (2) Single-volunteer surgical invalidation reloads ONLY that volunteer.
        setVolunteerName('Johnny Doe');
        invalidateCache('event.volunteer', { eventId: event.id, userId: 7 });

        const afterVolunteer = (await store.get(event))!;
        expect(counts.volunteers).toBe(1);
        expect(counts.singleVolunteer).toBe(1);
        expect(afterVolunteer.volunteers.getVolunteer(7)?.name).toBe('Johnny Doe');

        // (3) Festival program invalidation reloads ONLY `program`.
        invalidateCache('event.program', { festivalId: 9001 });
        await store.get(event);
        expect(counts.program).toBe(2);
        expect(counts.teams).toBe(1);

        // (4) Full invalidation clears the entry and reloads all slices.
        setShiftTitle('VIP Entrance');
        invalidateCache('event', { eventId: event.id });

        const afterFull = (await store.get(event))!;
        expect(counts.boundaryHours).toBe(2);
        expect(counts.shifts).toBe(2);
        expect(afterFull.shifts.getShift(1)?.name).toBe('VIP Entrance');
    });

    it('reloads only boundary hours when resetBoundaryHours() is invoked on cached entries',
        async () =>
    {
        const event = createMockEvent();
        const { counts, loaders } = createSpyLoaders();
        const store = new EventStateStore(loaders);

        await store.get(event);
        expect(counts.boundaryHours).toBe(1);
        expect(counts.volunteers).toBe(1);

        const entry = Cache.getInstance('EventState').get(event.id);
        expect(entry).toBeDefined();

        entry!.resetBoundaryHours();
        await store.get(event);

        expect(counts.boundaryHours).toBe(2);
        expect(counts.volunteers).toBe(1);
        expect(counts.shifts).toBe(1);
        expect(counts.program).toBe(1);
    });

    it('recovers cleanly from a transient initial load failure without poisoning the cache',
        async () =>
    {
        const event = createMockEvent();
        const { counts, loaders } = createSpyLoaders();

        const baseLoadShifts = loaders.loadShifts;
        let failNextLoad = true;
        loaders.loadShifts = async eventId => {
            if (failNextLoad) {
                failNextLoad = false;
                throw new Error('Transient DB error');
            }

            return await baseLoadShifts(eventId);
        };

        const store = new EventStateStore(loaders);

        await expect(store.get(event)).rejects.toThrow('Transient DB error');

        const state = await store.get(event);
        expect(state).toBeDefined();
        expect(state!.shifts.getShift(1)?.name).toBe('Entrance');
        expect(counts.shifts).toBe(1);
        expect(counts.program).toBe(2);
    });

    it('preserves dirty state and festivalId across transient incremental refresh failures',
        async () =>
    {
        const event = createMockEvent(42, 9001);
        const { counts, loaders, setAssignmentEnd, setVolunteerName } = createSpyLoaders();
        const store = new EventStateStore(loaders);

        await store.get(event);

        // (1) Failed slice refresh must retry on the next read instead of serving stale state.
        const baseLoadSchedule = loaders.loadSchedule;
        let failSchedule = true;
        loaders.loadSchedule = async eventId => {
            if (failSchedule) {
                failSchedule = false;
                throw new Error('Schedule query failed');
            }

            return await baseLoadSchedule(eventId);
        };

        setAssignmentEnd(ms('2026-06-13T17:00:00+02:00'));
        invalidateCache('event.schedule', { eventId: event.id });

        await expect(store.get(event)).rejects.toThrow('Schedule query failed');

        const afterSchedule = (await store.get(event))!;
        expect(counts.schedule).toBe(2);
        expect(afterSchedule.at(zdt('2026-06-13T16:30:00+02:00')).volunteer(7)?.status)
            .toBe('on-shift');

        // (2) Failed single-volunteer refresh must retry on the next read.
        const baseLoadSingleVolunteer = loaders.loadSingleVolunteer;
        let failSingleVolunteer = true;
        loaders.loadSingleVolunteer = async (eventId, userId) => {
            if (failSingleVolunteer) {
                failSingleVolunteer = false;
                throw new Error('Volunteer query failed');
            }

            return await baseLoadSingleVolunteer(eventId, userId);
        };

        setVolunteerName('Jane Doe');
        invalidateCache('event.volunteer', { eventId: event.id, userId: 7 });

        await expect(store.get(event)).rejects.toThrow('Volunteer query failed');

        const afterVolunteer = (await store.get(event))!;
        expect(counts.singleVolunteer).toBe(1);
        expect(afterVolunteer.volunteers.getVolunteer(7)?.name).toBe('Jane Doe');

        // (3) Failed festivalId change must not commit the new festivalId before loadProgram.
        const baseLoadProgram = loaders.loadProgram;
        let failProgram = true;
        loaders.loadProgram = async festivalId => {
            if (failProgram) {
                failProgram = false;
                throw new Error('Program query failed');
            }

            return await baseLoadProgram(festivalId);
        };

        const updatedEvent = createMockEvent(42, 9002);
        await expect(store.get(updatedEvent)).rejects.toThrow('Program query failed');

        const entry = Cache.getInstance('EventState').get(event.id);
        expect(entry?.festivalId).toBe(9001);

        await store.get(updatedEvent);
        expect(entry?.festivalId).toBe(9002);
        expect(counts.program).toBe(2);
    });

    it('coalesces multiple waiters onto a single follow-up rebuild after mid-flight invalidation',
        async () =>
    {
        const event = createMockEvent();
        const { counts, loaders, setShiftTitle } = createSpyLoaders();

        const baseLoadShifts = loaders.loadShifts;
        const resolvers: Array<() => void> = [];
        loaders.loadShifts = async eventId => {
            await new Promise<void>(resolve => {
                resolvers.push(resolve);
            });
            return await baseLoadShifts(eventId);
        };

        const store = new EventStateStore(loaders);

        // Start three concurrent callers: A initiates rebuild #1, B and C wait on it.
        const callerA = store.get(event);
        const callerB = store.get(event);
        const callerC = store.get(event);

        // Invalidate shifts while rebuild #1 is in flight.
        setShiftTitle('Updated Entrance');
        invalidateCache('event.shifts', { eventId: event.id });

        // Release rebuild #1; both B and C should coalesce onto a single rebuild #2.
        expect(resolvers).toHaveLength(1);
        resolvers[0]();

        await callerA;

        // Wait a microtask tick so B and C both react to rebuild #1 settling.
        await Promise.resolve();
        expect(resolvers).toHaveLength(2);
        resolvers[1]();

        const [ stateB, stateC ] = await Promise.all([ callerB, callerC ]);
        expect(counts.shifts).toBe(2);
        expect(stateB).toBe(stateC);
        expect(stateB?.shifts.getShift(1)?.name).toBe('Updated Entrance');
    });

    it('reloads only teams on environment invalidation and preserves portal metadata',
        async () =>
    {
        const event = createMockEvent();
        const { counts, loaders } = createSpyLoaders();

        let announcement = 'Initial team update';
        let portalStart = zdt('2026-06-01T10:00:00+02:00');
        let portalEnd = zdt('2026-06-20T22:00:00+02:00');
        const updatedMs = ms('2026-06-10T12:00:00+02:00');

        const baseLoadTeams = loaders.loadTeams;
        loaders.loadTeams = async eventId => {
            const slice = await baseLoadTeams(eventId);
            return {
                ...slice,
                teams: slice.teams.map(team => ({
                    ...team,
                    announcement,
                    announcementUpdatedMs: updatedMs,
                    portalStart,
                    portalEnd,
                })),
            };
        };

        const store = new EventStateStore(loaders);
        const initial = (await store.get(event))!;
        const initialTeam = initial.volunteers.getTeam(5);
        expect(initialTeam?.announcement).toBe('Initial team update');
        expect(initialTeam?.announcementUpdatedMs).toBe(updatedMs);
        expect(initialTeam?.portalStart?.equals(portalStart)).toBe(true);
        expect(initialTeam?.portalEnd?.equals(portalEnd)).toBe(true);

        announcement = 'Updated team announcement';
        portalStart = zdt('2026-06-02T09:00:00+02:00');
        portalEnd = zdt('2026-06-21T23:00:00+02:00');
        invalidateCache('environment');

        const refreshed = (await store.get(event))!;
        expect(counts.teams).toBe(2);
        expect(counts.program).toBe(1);
        expect(counts.volunteers).toBe(1);
        expect(counts.shifts).toBe(1);
        expect(counts.schedule).toBe(1);

        const refreshedTeam = refreshed.volunteers.getTeam(5);
        expect(refreshedTeam?.announcement).toBe('Updated team announcement');
        expect(refreshedTeam?.portalStart?.equals(portalStart)).toBe(true);
        expect(refreshedTeam?.portalEnd?.equals(portalEnd)).toBe(true);
    });
});
