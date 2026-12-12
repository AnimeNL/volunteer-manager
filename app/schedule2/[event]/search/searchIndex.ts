// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { createHash } from 'node:crypto';

import type { EventState, EventTeam, EventVolunteer, ScheduleProgram } from '@lib/event';
import type { KnowledgeBaseCategoryDetail } from '../knowledge/knowledgeData';
import type { ScheduleAccessContext, VolunteerAccess } from '../lib/access';
import type { SearchIndexConfig, SearchIndexPayload } from './searchTypes';
import { getVisibleKnowledgeBase } from '../knowledge/knowledgeData';
import { getVolunteerHotelBookings } from '../hotel/hotelData';
import { hasVendorSchedule } from '../vendors/vendorData';
import { normalizeString } from '@lib/StringScore';
import { readSettings } from '@lib/Settings';

import { kAnyTeam } from '@lib/auth/access';
import { kSearchActivityHiddenFlag } from './searchTypes';
import { kVendorTeam } from '@lib/database/Types';

type ActivityTuple = SearchIndexPayload['activities'][number];
type AreaTuple = SearchIndexPayload['areas'][number];
type LocationTuple = SearchIndexPayload['locations'][number];

interface PrebuiltProgramCorpus {
    areas: AreaTuple[];
    locations: LocationTuple[];
    publicActivities: ActivityTuple[];
    syntheticActivities: { activityId: number; tuple: ActivityTuple }[];
}

const kObjectRevisions = new WeakMap<object, number>();
const kProgramCorpusCache = new WeakMap<ScheduleProgram, PrebuiltProgramCorpus>();
const kPlainAnswerCache = new WeakMap<object, Map<string, string>>();
let kNextRevision = 1;

function getObjectRevision(ref?: object): number {
    if (!ref)
        return 0;

    let revision = kObjectRevisions.get(ref);
    if (revision === undefined) {
        revision = kNextRevision++;
        kObjectRevisions.set(ref, revision);
    }

    return revision;
}

function stripMarkdown(markdown: string): string {
    return markdown
        .replace(/```[^\n]*\n?/g, ' ')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/^[ \t]*(?:#{1,6}|>+|\d+\.|[-*+])[ \t]+/gm, '')
        .replace(/(\*\*|__|\*|_|`|~~)/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function getPlainAnswers(
    cacheKey: object,
    categories: readonly KnowledgeBaseCategoryDetail[]): Map<string, string>
{
    let answers = kPlainAnswerCache.get(cacheKey);
    if (!answers) {
        answers = new Map();
        kPlainAnswerCache.set(cacheKey, answers);
    }

    for (const category of categories) {
        for (const question of category.questions) {
            const key = `${category.id}:${question.id}`;
            if (!answers.has(key))
                answers.set(key, stripMarkdown(question.answer));
        }
    }

    return answers;
}

function resolveActivityLocationLabel(
    program: ScheduleProgram,
    locationIds: readonly number[]): string
{
    const names = new Set<string>();
    for (const locationId of locationIds) {
        const name = program.getLocation(locationId)?.name;
        if (name)
            names.add(name);
    }

    if (names.size === 0)
        return '';
    if (names.size === 1)
        return [ ...names ][0];

    return 'Multiple locations';
}

function getProgramCorpus(program: ScheduleProgram): PrebuiltProgramCorpus {
    const cached = kProgramCorpusCache.get(program);
    if (cached)
        return cached;

    const areas: AreaTuple[] = program.getAreas().map(area => [
        area.id,
        area.name,
        program.getLocations(area.id).length,
    ]);

    const locations: LocationTuple[] = program.getLocations().map(location => {
        const areaName = program.getArea(location.areaId)?.name ?? '';
        const singleActivityId = program.getSingleActivityForLocation(location.id);
        return singleActivityId !== undefined
            ? [ location.id, location.name, areaName, singleActivityId ]
            : [ location.id, location.name, areaName ];
    });

    const publicActivities: ActivityTuple[] = [];
    const syntheticActivities: { activityId: number; tuple: ActivityTuple }[] = [];

    for (const activity of program.getActivities()) {
        const timeslots = program.getTimeslotsForActivity(activity.id);
        let lastEndMs = 0;
        for (const slot of timeslots) {
            if (slot.endMs > lastEndMs)
                lastEndMs = slot.endMs;
        }

        const tuple: ActivityTuple = [
            activity.id,
            activity.title,
            resolveActivityLocationLabel(program, activity.locationIds),
            activity.visible ? 0 : kSearchActivityHiddenFlag,
            lastEndMs,
        ];

        if (program.isSyntheticActivity(activity.id))
            syntheticActivities.push({ activityId: activity.id, tuple });
        else
            publicActivities.push(tuple);
    }

    const corpus: PrebuiltProgramCorpus = {
        areas,
        locations,
        publicActivities,
        syntheticActivities,
    };
    kProgramCorpusCache.set(program, corpus);
    return corpus;
}

function matchesETag(ifNoneMatch: string | null | undefined, etag: string): boolean {
    if (!ifNoneMatch)
        return false;

    for (const candidate of ifNoneMatch.split(',')) {
        const normalized = candidate.trim().replace(/^W\//, '');
        if (normalized === '*' || normalized === etag)
            return true;
    }

    return false;
}

function computeETag(parts: readonly (boolean | number | string)[]): string {
    const digest = createHash('sha256')
        .update(parts.join('|'))
        .digest('base64url')
        .slice(0, 16);
    return `"${digest}"`;
}

function collectActivitiesAndTitles(
    program: ScheduleProgram,
    volunteers: VolunteerAccess,
    corpus: PrebuiltProgramCorpus): {
    activities: ActivityTuple[];
    normalizedTitles: Map<number, string>;
} {
    const activities: ActivityTuple[] = [ ...corpus.publicActivities ];
    const normalizedTitles = new Map<number, string>();

    for (const [ id, title ] of corpus.publicActivities)
        normalizedTitles.set(id, normalizeString(title));

    for (const entry of corpus.syntheticActivities) {
        const hasVisibleAssignment = program.getAssignmentsForActivity(entry.activityId).some(
            assignment => volunteers.canSeeShift(assignment.id));
        if (!hasVisibleAssignment)
            continue;

        activities.push(entry.tuple);
        normalizedTitles.set(entry.activityId, normalizeString(entry.tuple[1]));
    }

    return { activities, normalizedTitles };
}

function collectVisibleShifts(
    eventState: EventState,
    program: ScheduleProgram,
    volunteers: VolunteerAccess,
    viewerUserId: number,
    normalizedTitles: ReadonlyMap<number, string>): SearchIndexPayload['shifts']
{
    const shifts: SearchIndexPayload['shifts'] = [];
    const seen = new Set<string>();

    for (const shift of eventState.shifts.getShifts()) {
        const activityId = program.getActivityIdForShift(shift.id);
        if (activityId === undefined)
            continue;

        const isVisibleTeam = volunteers.canSeeTeam(shift.teamId);
        const isAssignedToViewer = !isVisibleTeam && eventState.shifts
            .getAssignmentsForShift(shift.id)
            .some(assignment => assignment.userId === viewerUserId);
        if (!isVisibleTeam && !isAssignedToViewer)
            continue;

        const team = eventState.volunteers.getTeam(shift.teamId);
        if (!team)
            continue;

        const normalizedName = normalizeString(shift.name);
        if (normalizedTitles.get(activityId) === normalizedName)
            continue;

        const dedupeKey = `${activityId}:${normalizedName}`;
        if (seen.has(dedupeKey))
            continue;

        seen.add(dedupeKey);
        shifts.push([ activityId, shift.name, team.name, team.colourLight ]);
    }

    return shifts;
}

function formatVolunteerSubtitle(
    eventState: EventState,
    volunteer: EventVolunteer,
    visibleTeamIds: ReadonlySet<number>,
    visibleTeamCount: number): string
{
    const visibleParticipations = volunteer.participations.filter(
        entry => visibleTeamIds.has(entry.teamId));

    if (visibleTeamCount <= 1 && visibleParticipations.length === 1) {
        const participation = visibleParticipations[0];
        const roleName = eventState.volunteers.getRole(participation.roleId)?.name;
        if (roleName)
            return roleName;

        const team = eventState.volunteers.getTeam(participation.teamId);
        return team?.title ?? team?.name ?? '';
    }

    return visibleParticipations
        .map(entry => eventState.volunteers.getTeam(entry.teamId)?.name)
        .filter((name): name is string => !!name)
        .join(', ');
}

function collectTeamsAndVolunteers(
    eventState: EventState,
    volunteers: VolunteerAccess,
    visibleTeams: readonly EventTeam[]): {
    teams: SearchIndexPayload['teams'];
    volunteerEntries: SearchIndexPayload['volunteers'];
} {
    const nonEmptyTeams: { count: number; team: EventTeam }[] = [];
    for (const team of visibleTeams) {
        const count = eventState.volunteers.getVolunteers({ teamId: team.id }).length;
        if (count > 0)
            nonEmptyTeams.push({ count, team });
    }

    const singleTeam: 0 | 1 = nonEmptyTeams.length === 1 ? 1 : 0;
    const teams: SearchIndexPayload['teams'] = nonEmptyTeams.map(({ count, team }) => [
        team.slug,
        team.name,
        count,
        team.colourLight,
        singleTeam,
    ]);

    const volunteerEntries: SearchIndexPayload['volunteers'] = [];
    for (const volunteer of eventState.volunteers.getVolunteers()) {
        const accessResult = volunteers.queryVolunteer(volunteer.id);
        if (accessResult?.level !== 'full')
            continue;

        const subtitle = formatVolunteerSubtitle(
            eventState, volunteer, accessResult.visibleTeamIds, nonEmptyTeams.length);
        volunteerEntries.push(volunteer.avatar
            ? [ volunteer.id, volunteer.name, subtitle, volunteer.avatar ]
            : [ volunteer.id, volunteer.name, subtitle ]);
    }

    return { teams, volunteerEntries };
}

function collectShortcuts(params: {
    dutyBooks: readonly EventTeam[];
    hasFirstAid: boolean;
    hasHelpRequests: boolean;
    hasHotelRoom: boolean;
    hasScanner: boolean;
    hasSecurity: boolean;
}): SearchIndexPayload['shortcuts'] {
    const shortcuts: SearchIndexPayload['shortcuts'] = [
        [ '/schedule', 'Your schedule', 'Shifts & favourites', 'schedule' ],
    ];

    if (params.hasHotelRoom)
        shortcuts.push([ '/hotel', 'Hotel room', 'Room details', 'hotel' ]);
    if (params.hasScanner)
        shortcuts.push([ '/scanner', 'QR Scanner', 'Scan tickets', 'scanner' ]);

    if (params.dutyBooks.length === 1) {
        const team = params.dutyBooks[0];
        shortcuts.push([ `/duty-book/${team.slug}`, 'Duty book', team.name, 'duty-book' ]);
    } else if (params.dutyBooks.length > 1) {
        shortcuts.push([ '/duty-book', 'Duty book', 'Incident log', 'duty-book' ]);
        for (const team of params.dutyBooks) {
            shortcuts.push([
                `/duty-book/${team.slug}`,
                `Duty book — ${team.name}`,
                'Incident log',
                'duty-book',
            ]);
        }
    }

    if (params.hasFirstAid)
        shortcuts.push([ '/vendors/first-aid', 'First Aid', 'Vendor schedule', 'first-aid' ]);
    if (params.hasSecurity)
        shortcuts.push([ '/vendors/security', 'Security', 'Vendor schedule', 'security' ]);
    if (params.hasHelpRequests)
        shortcuts.push([ '/help-requests', 'Help requests', 'Active requests', 'help-requests' ]);

    shortcuts.push([ '/feedback', 'Feedback', 'Share feedback', 'feedback' ]);
    return shortcuts;
}

/**
 * Builds the permission-filtered search index and deterministic `ETag` for `context`. When
 * `options.ifNoneMatch` matches the computed `ETag`, skips payload projection and returns
 * `{ etag }` so callers can emit `304 Not Modified` with zero JSON serialization overhead.
 */
export async function buildScheduleSearchIndex(
    context: ScheduleAccessContext,
    options?: { ifNoneMatch?: string | null }): Promise<{
    etag: string;
    payload?: SearchIndexPayload;
}> {
    const { access, event, eventState, user, volunteers } = context;

    const canViewVendors = access.can('volunteers.vendor-teams', 'read', {
        event: event.slug,
        team: kAnyTeam,
    });

    const [ knowledge, hotelBookings, settings, hasFirstAid, hasSecurity ] = await Promise.all([
        getVisibleKnowledgeBase(context),
        getVolunteerHotelBookings(event, user.id),
        readSettings([
            'schedule-enable-scanner',
            'schedule-search-candidate-fuzziness',
            'schedule-search-candidate-minimum-score',
            'schedule-search-result-limit',
        ]),
        canViewVendors ? hasVendorSchedule(event, kVendorTeam.FirstAid) : false,
        canViewVendors ? hasVendorSchedule(event, kVendorTeam.Security) : false,
    ]);

    const config: SearchIndexConfig = {
        fuzziness: settings['schedule-search-candidate-fuzziness'] ?? 0.04,
        limit: settings['schedule-search-result-limit'] ?? 5,
        minimumScore: settings['schedule-search-candidate-minimum-score'] ?? 0.37,
    };

    const allTeams = eventState?.volunteers.getTeams() ?? [];
    const visibleTeams = allTeams.filter(team => volunteers.canSeeTeam(team.id));
    const dutyBooks = allTeams.filter(team => volunteers.canSeeDutyBook(team.id));
    const hasHotelRoom = hotelBookings.length > 0;
    const hasScanner = !!settings['schedule-enable-scanner'];
    const hasHelpRequests = access.can('event.help-requests', { event: event.slug });

    const scheduleProgram = eventState?.scheduleProgram;
    const etag = computeETag([
        'v1',
        event.id,
        user.id,
        getObjectRevision(scheduleProgram),
        getObjectRevision(eventState?.volunteers),
        getObjectRevision(eventState?.shifts),
        getObjectRevision(knowledge.cacheKey),
        visibleTeams.map(team => team.id).join(','),
        dutyBooks.map(team => team.id).join(','),
        knowledge.categories.map(category => category.id).join(','),
        hasHotelRoom,
        hasScanner,
        hasHelpRequests,
        hasFirstAid,
        hasSecurity,
        config.fuzziness,
        config.limit,
        config.minimumScore,
    ]);

    if (matchesETag(options?.ifNoneMatch, etag))
        return { etag };

    const programCorpus = scheduleProgram ? getProgramCorpus(scheduleProgram) : undefined;
    const { activities, normalizedTitles } = scheduleProgram && programCorpus
        ? collectActivitiesAndTitles(scheduleProgram, volunteers, programCorpus)
        : { activities: [], normalizedTitles: new Map<number, string>() };

    const shifts = eventState && scheduleProgram
        ? collectVisibleShifts(eventState, scheduleProgram, volunteers, user.id, normalizedTitles)
        : [];

    const { teams, volunteerEntries } = eventState
        ? collectTeamsAndVolunteers(eventState, volunteers, visibleTeams)
        : { teams: [], volunteerEntries: [] };

    const plainAnswers = getPlainAnswers(knowledge.cacheKey, knowledge.categories);
    const knowledgeCategories: SearchIndexPayload['knowledgeCategories'] = [];
    const knowledgeQuestions: SearchIndexPayload['knowledgeQuestions'] = [];

    for (const category of knowledge.categories) {
        const limited: 0 | 1 = category.limited ? 1 : 0;
        knowledgeCategories.push([ category.id, category.title, category.icon, limited ]);

        for (const question of category.questions) {
            const plainAnswer = plainAnswers.get(`${category.id}:${question.id}`) ?? '';
            knowledgeQuestions.push([
                category.id,
                question.id,
                question.question,
                category.title,
                limited,
                plainAnswer,
            ]);
        }
    }

    const payload: SearchIndexPayload = {
        config,
        activities,
        areas: programCorpus?.areas ?? [],
        knowledgeCategories,
        knowledgeQuestions,
        locations: programCorpus?.locations ?? [],
        shifts,
        shortcuts: collectShortcuts({
            dutyBooks,
            hasFirstAid,
            hasHelpRequests,
            hasHotelRoom,
            hasScanner,
            hasSecurity,
        }),
        teams,
        volunteers: volunteerEntries,
    };

    return { etag, payload };
}
