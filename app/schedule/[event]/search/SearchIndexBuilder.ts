// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { createHash } from 'node:crypto';

import type { EventTeam, EventVolunteer, ScheduleProgram } from '@lib/event';
import type { KnowledgeBaseCategoryDetail } from '../knowledge/knowledgeData';
import type { ScheduleAccessContext } from '../lib/access';
import type { SearchIndexConfig, SearchIndexPayload } from './searchTypes';
import { DutyBook } from '../duty-book/DutyBook';
import { EventTickets } from '../events/EventTickets';
import { VendorSchedule } from '../vendors/VendorSchedule';
import { formatProgramLocationLabel } from '../lib/programTime';
import { getVisibleKnowledgeBase } from '../knowledge/knowledgeData';
import { getVolunteerHotelBookings } from '../hotel/hotelData';
import { normalizeString } from '@lib/StringScore';
import { readSettings } from '@lib/Settings';

import { kAnyTeam } from '@lib/auth/access';
import { kSearchActivityHiddenFlag } from './searchTypes';

const kWhitespacePattern = /\s+/g;
const kCodeFencePattern = /```[^\n]*\n?/g;
const kContainerDirectivePattern =
    /^[ \t]*:::[a-zA-Z]?[\w-]*(?:\[[^\]]*\])?(?:\{[^}\n]*\})?[ \t]*$/gm;
const kLeafDirectivePattern =
    /^[ \t]*::[a-zA-Z][\w-]*(?:\[([^\]]*)\])?(?:\{[^}\n]*\})?[ \t]*$/gm;
const kImagePattern = /!\[([^\]]*)\]\([^)]*\)/g;
const kLinkPattern = /\[([^\]]+)\]\([^)]*\)/g;
const kBlockPrefixPattern = /^[ \t]*(?:#{1,6}|>+|\d+\.|[-*+])[ \t]+/gm;
const kInlineMarkdownPattern = /(\*\*|__|\*|_|`|~~)/g;
const kWeakEtagPrefixPattern = /^W\//;

type ActivityTuple = SearchIndexPayload['activities'][number];
type AreaTuple = SearchIndexPayload['areas'][number];
type LocationTuple = SearchIndexPayload['locations'][number];

interface PrebuiltProgramCorpus {
    areas: AreaTuple[];
    locations: LocationTuple[];
    publicActivities: ActivityTuple[];
    syntheticActivities: { activityId: number; tuple: ActivityTuple }[];
}

/**
 * Builds a permission-filtered schedule search index and deterministic `ETag` for a signed-in
 * volunteer's `ScheduleAccessContext`, reusing shared immutable programme and knowledge projections
 * across requests.
 */
export class SearchIndexBuilder {
    static readonly #objectRevisions = new WeakMap<object, number>();
    static readonly #programCorpusCache = new WeakMap<ScheduleProgram, PrebuiltProgramCorpus>();
    static readonly #plainAnswerCache = new WeakMap<object, Map<string, string>>();
    static #nextRevision = 1;

    readonly #context: ScheduleAccessContext;

    constructor(context: ScheduleAccessContext) {
        this.#context = context;
    }

    /**
     * Builds the search index and deterministic `ETag`. When `options.ifNoneMatch` matches the
     * computed `ETag`, skips payload projection and returns `{ etag }` so callers can emit
     * `304 Not Modified` with zero JSON serialisation overhead.
     */
    async build(options?: { ifNoneMatch?: string | null }): Promise<{
        etag: string;
        payload?: SearchIndexPayload;
    }> {
        const { access, event, eventState, user, volunteers } = this.#context;

        const canViewVendors = access.can(
            'volunteers.vendor-teams', 'read', { event: event.slug, team: kAnyTeam });

        const allTeams = eventState?.volunteers.getTeams() ?? [];
        const visibleTeams = allTeams.filter(team => volunteers.canSeeTeam(team.id));
        const dutyBooks = allTeams.filter(team => volunteers.canSeeDutyBook(team.id));

        const [ knowledge, hotelBookings, ticket, settings, vendorData, dutyBookData ] =
            await Promise.all([
                getVisibleKnowledgeBase(this.#context),
                getVolunteerHotelBookings(event, user.id),
                new EventTickets(event).getVolunteerTicket(user.id),
                readSettings([
                    'schedule-enable-scanner',
                    'schedule-search-candidate-fuzziness',
                    'schedule-search-candidate-minimum-score',
                    'schedule-search-result-limit',
                ]),
                canViewVendors ? new VendorSchedule(event).getSearchData() : {
                    cacheKey: undefined, hasFirstAid: false, hasSecurity: false, members: [],
                },
                dutyBooks.length > 0 ? new DutyBook(this.#context).getSearchEntries() : {
                    cacheKey: undefined, entries: [],
                },
            ]);

        const { hasFirstAid, hasSecurity } = vendorData;
        const config: SearchIndexConfig = {
            fuzziness: settings['schedule-search-candidate-fuzziness'] ?? 0.04,
            limit: settings['schedule-search-result-limit'] ?? 5,
            minimumScore: settings['schedule-search-candidate-minimum-score'] ?? 0.37,
        };

        const hasHotelRoom = hotelBookings.length > 0;
        const hasScanner = !!settings['schedule-enable-scanner'];
        const hasHelpRequests = access.can('event.help-requests', { event: event.slug });
        const hasTicket = Boolean(ticket);

        const scheduleProgram = eventState?.scheduleProgram;
        const rev = SearchIndexBuilder.#getObjectRevision;
        const etag = SearchIndexBuilder.#computeETag([
            'v4',
            event.id,
            user.id,
            rev(scheduleProgram),
            rev(eventState?.volunteers),
            rev(eventState?.shifts),
            rev(knowledge.cacheKey),
            rev(vendorData.cacheKey),
            rev(dutyBookData.cacheKey),
            visibleTeams.map(team => team.id).join(','),
            dutyBooks.map(team => team.id).join(','),
            knowledge.categories.map(category => category.id).join(','),
            hasHotelRoom,
            hasScanner,
            hasHelpRequests,
            hasTicket,
            hasFirstAid,
            hasSecurity,
            config.fuzziness,
            config.limit,
            config.minimumScore,
        ]);

        if (SearchIndexBuilder.#matchesETag(options?.ifNoneMatch, etag))
            return { etag };

        const programCorpus = scheduleProgram
            ? SearchIndexBuilder.#getProgramCorpus(scheduleProgram)
            : undefined;
        const { activities, normalizedTitles } = programCorpus
            ? this.#collectActivitiesAndTitles(programCorpus)
            : { activities: [], normalizedTitles: new Map<number, string>() };

        const dutyBookEntries: SearchIndexPayload['dutyBookEntries'] = [];
        for (const entry of dutyBookData.entries) {
            const team = eventState?.volunteers.getTeam(entry.teamId);
            if (!team)
                continue;

            const normalizedText = entry.text.replace(kWhitespacePattern, ' ').trim();
            const label = entry.summary?.trim() || (
                normalizedText.length > 80
                    ? `${normalizedText.slice(0, 79)}…`
                    : normalizedText
            );
            dutyBookEntries.push([
                entry.id, label, normalizedText, team.slug, team.name,
                team.colourLight, team.colourDark, entry.hidden ? 1 : 0,
            ]);
        }

        return {
            etag,
            payload: {
                config,
                activities,
                areas: programCorpus?.areas ?? [],
                dutyBookEntries,
                ...this.#collectKnowledge(knowledge.cacheKey, knowledge.categories),
                locations: programCorpus?.locations ?? [],
                shifts: scheduleProgram
                    ? this.#collectVisibleShifts(scheduleProgram, normalizedTitles)
                    : [],
                shortcuts: this.#collectShortcuts({
                    dutyBooks, hasFirstAid, hasHelpRequests, hasHotelRoom, hasScanner, hasSecurity,
                    hasTicket,
                }),
                ...this.#collectTeamsAndVolunteers(visibleTeams),
                vendors: vendorData.members.map(member => [ member.id, member.name, member.team ]),
            },
        };
    }

    #collectActivitiesAndTitles(corpus: PrebuiltProgramCorpus): {
        activities: ActivityTuple[];
        normalizedTitles: Map<number, string>;
    } {
        const { volunteers } = this.#context;
        const activities: ActivityTuple[] = [ ...corpus.publicActivities ];
        const normalizedTitles = new Map<number, string>();

        for (const [ id, title ] of corpus.publicActivities)
            normalizedTitles.set(id, normalizeString(title));

        for (const entry of corpus.syntheticActivities) {
            if (!volunteers.canSeeActivity(entry.activityId))
                continue;
            activities.push(entry.tuple);
            normalizedTitles.set(entry.activityId, normalizeString(entry.tuple[1]));
        }

        return { activities, normalizedTitles };
    }

    #collectVisibleShifts(
        program: ScheduleProgram,
        normalizedTitles: ReadonlyMap<number, string>): SearchIndexPayload['shifts']
    {
        const { eventState, user, volunteers } = this.#context;
        if (!eventState)
            return [];

        const viewerShiftIds = new Set(
            eventState.shifts.getAssignmentsForVolunteer(user.id).map(a => a.shiftId));
        const shifts: SearchIndexPayload['shifts'] = [];
        const seen = new Set<string>();

        for (const shift of eventState.shifts.getShifts()) {
            const activityId = program.getActivityIdForShift(shift.id);
            if (activityId === undefined ||
                (!volunteers.canSeeTeam(shift.teamId) && !viewerShiftIds.has(shift.id)))
            {
                continue;
            }

            const team = eventState.volunteers.getTeam(shift.teamId);
            const normalizedName = normalizeString(shift.name);
            const dedupeKey = `${activityId}:${normalizedName}`;
            if (!team || normalizedTitles.get(activityId) === normalizedName || seen.has(dedupeKey))
                continue;

            seen.add(dedupeKey);
            shifts.push([ activityId, shift.name, team.name, team.colourLight, team.colourDark ]);
        }

        return shifts;
    }

    #formatVolunteerSubtitle(
        volunteer: EventVolunteer,
        visibleTeamIds: ReadonlySet<number>,
        visibleTeamCount: number): string
    {
        const { eventState } = this.#context;
        if (!eventState)
            return '';

        const visible = volunteer.participations.filter(entry => visibleTeamIds.has(entry.teamId));
        if (visibleTeamCount <= 1 && visible.length === 1) {
            const participation = visible[0];
            const team = eventState.volunteers.getTeam(participation.teamId);
            return eventState.volunteers.getRole(participation.roleId)?.name ??
                team?.title ?? team?.name ?? '';
        }

        return visible
            .map(entry => eventState.volunteers.getTeam(entry.teamId)?.name)
            .filter(Boolean)
            .join(', ');
    }

    #collectTeamsAndVolunteers(visibleTeams: readonly EventTeam[]): {
        teams: SearchIndexPayload['teams'];
        volunteers: SearchIndexPayload['volunteers'];
    } {
        const { eventState, volunteers: volunteerAccess } = this.#context;
        if (!eventState)
            return { teams: [], volunteers: [] };

        const nonEmptyTeams = visibleTeams
            .map(team => ({
                count: eventState.volunteers.getVolunteers({ teamId: team.id }).length,
                team,
            }))
            .filter(entry => entry.count > 0);
        const singleTeam: 0 | 1 = nonEmptyTeams.length === 1 ? 1 : 0;
        const teams: SearchIndexPayload['teams'] = nonEmptyTeams.map(({ count, team }) => [
            team.slug, team.name, count, team.colourLight, team.colourDark, singleTeam,
        ]);

        const volunteers: SearchIndexPayload['volunteers'] = [];
        for (const volunteer of eventState.volunteers.getVolunteers()) {
            const accessResult = volunteerAccess.queryVolunteer(volunteer.id);
            if (accessResult?.level !== 'full')
                continue;

            const subtitle = this.#formatVolunteerSubtitle(
                volunteer, accessResult.visibleTeamIds, nonEmptyTeams.length);
            volunteers.push(volunteer.avatar
                ? [ volunteer.id, volunteer.name, subtitle, volunteer.avatar ]
                : [ volunteer.id, volunteer.name, subtitle ]);
        }

        return { teams, volunteers };
    }

    #collectKnowledge(
        cacheKey: object,
        categories: readonly KnowledgeBaseCategoryDetail[]): {
        knowledgeCategories: SearchIndexPayload['knowledgeCategories'];
        knowledgeQuestions: SearchIndexPayload['knowledgeQuestions'];
    } {
        let plainAnswers = SearchIndexBuilder.#plainAnswerCache.get(cacheKey);
        if (!plainAnswers) {
            plainAnswers = new Map();
            SearchIndexBuilder.#plainAnswerCache.set(cacheKey, plainAnswers);
        }

        const knowledgeCategories: SearchIndexPayload['knowledgeCategories'] = [];
        const knowledgeQuestions: SearchIndexPayload['knowledgeQuestions'] = [];

        for (const category of categories) {
            const limited: 0 | 1 = category.limited ? 1 : 0;
            knowledgeCategories.push([ category.id, category.title, category.icon, limited ]);

            for (const question of category.questions) {
                const key = `${category.id}:${question.id}`;
                let plainAnswer = plainAnswers.get(key);
                if (plainAnswer === undefined) {
                    plainAnswer = SearchIndexBuilder.#stripMarkdown(question.answer);
                    plainAnswers.set(key, plainAnswer);
                }
                knowledgeQuestions.push([
                    category.id, question.id, question.question, category.title, limited,
                    plainAnswer,
                ]);
            }
        }

        return { knowledgeCategories, knowledgeQuestions };
    }

    #collectShortcuts(params: {
        dutyBooks: readonly EventTeam[];
        hasFirstAid: boolean;
        hasHelpRequests: boolean;
        hasHotelRoom: boolean;
        hasScanner: boolean;
        hasSecurity: boolean;
        hasTicket: boolean;
    }): SearchIndexPayload['shortcuts'] {
        const shortcuts: SearchIndexPayload['shortcuts'] = [
            [ '/schedule', 'Your schedule', 'Shifts & favourites', 'schedule' ],
        ];

        const addIf = (cond: boolean, entry: SearchIndexPayload['shortcuts'][number]) => {
            if (cond)
                shortcuts.push(entry);
        };

        addIf(params.hasTicket, [ '/ticket', 'Your ticket', 'Volunteer pass', 'ticket' ]);
        addIf(params.hasHotelRoom, [ '/hotel', 'Hotel room', 'Room details', 'hotel' ]);
        addIf(params.hasScanner, [ '/scanner', 'QR Scanner', 'Scan tickets', 'scanner' ]);

        if (params.dutyBooks.length === 1) {
            shortcuts.push([ '/duty-book', 'Duty book', params.dutyBooks[0].name, 'duty-book' ]);
        } else if (params.dutyBooks.length > 1) {
            shortcuts.push([ '/duty-book', 'Duty book', 'Incident log', 'duty-book' ]);
            for (const team of params.dutyBooks) {
                shortcuts.push([
                    `/duty-book?team=${encodeURIComponent(team.slug)}`,
                    `Duty book · ${team.name}`, 'Incident log', 'duty-book',
                ]);
            }
        }

        addIf(params.hasFirstAid,
            [ '/vendors/first-aid', 'First Aid', 'Vendor schedule', 'first-aid' ]);
        addIf(params.hasSecurity,
            [ '/vendors/security', 'Security', 'Vendor schedule', 'security' ]);
        addIf(params.hasHelpRequests,
            [ '/help-requests', 'Help requests', 'Active requests', 'help-requests' ]);

        shortcuts.push([ '/feedback', 'Feedback', 'Share feedback', 'feedback' ]);
        return shortcuts;
    }

    static #getObjectRevision(ref?: object): number {
        if (!ref)
            return 0;

        let revision = SearchIndexBuilder.#objectRevisions.get(ref);
        if (revision === undefined) {
            revision = SearchIndexBuilder.#nextRevision++;
            SearchIndexBuilder.#objectRevisions.set(ref, revision);
        }

        return revision;
    }

    static #stripMarkdown(markdown: string): string {
        return markdown
            .replace(kCodeFencePattern, ' ')
            .replace(kContainerDirectivePattern, '')
            .replace(kLeafDirectivePattern, '$1')
            .replace(kImagePattern, '$1')
            .replace(kLinkPattern, '$1')
            .replace(kBlockPrefixPattern, '')
            .replace(kInlineMarkdownPattern, '')
            .replace(kWhitespacePattern, ' ')
            .trim();
    }

    static #resolveActivityLocationLabel(
        program: ScheduleProgram,
        locationIds: readonly number[]): string
    {
        let firstLabel: string | undefined;
        for (const locationId of locationIds) {
            const label = formatProgramLocationLabel(program, locationId);
            if (!label)
                continue;
            if (firstLabel === undefined)
                firstLabel = label;
            else if (firstLabel !== label)
                return 'Multiple locations';
        }
        return firstLabel ?? '';
    }

    static #getProgramCorpus(program: ScheduleProgram): PrebuiltProgramCorpus {
        const cached = SearchIndexBuilder.#programCorpusCache.get(program);
        if (cached)
            return cached;

        const areas: AreaTuple[] = program.getAreas().map(
            area => [ area.id, area.name, program.getLocations(area.id).length ]);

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
            const lastEndMs = program.getTimeslotsForActivity(activity.id).reduce(
                (max, slot) => Math.max(max, slot.endMs), 0);
            const tuple: ActivityTuple = [
                activity.id,
                activity.title,
                SearchIndexBuilder.#resolveActivityLocationLabel(program, activity.locationIds),
                activity.visible ? 0 : kSearchActivityHiddenFlag,
                lastEndMs,
            ];

            if (program.isSyntheticActivity(activity.id))
                syntheticActivities.push({ activityId: activity.id, tuple });
            else
                publicActivities.push(tuple);
        }

        const corpus: PrebuiltProgramCorpus = {
            areas, locations, publicActivities, syntheticActivities,
        };
        SearchIndexBuilder.#programCorpusCache.set(program, corpus);
        return corpus;
    }

    static #matchesETag(ifNoneMatch: string | null | undefined, etag: string): boolean {
        return !!ifNoneMatch && ifNoneMatch.split(',').some(candidate => {
            const normalized = candidate.trim().replace(kWeakEtagPrefixPattern, '');
            return normalized === '*' || normalized === etag;
        });
    }

    static #computeETag(parts: readonly (boolean | number | string)[]): string {
        const digest = createHash('sha256')
            .update(parts.join('|'))
            .digest('base64url')
            .slice(0, 16);
        return `"${digest}"`;
    }
}
