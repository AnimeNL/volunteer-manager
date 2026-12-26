// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Domain entity category represented by a schedule search result.
 */
export type SearchResultType =
    | 'activity'
    | 'area'
    | 'duty-book'
    | 'knowledge'
    | 'location'
    | 'shift'
    | 'shortcut'
    | 'team'
    | 'vendor'
    | 'volunteer';

/**
 * Known icon identifiers for permission-gated portal shortcut results.
 */
export type SearchShortcutIcon =
    | 'duty-book'
    | 'feedback'
    | 'first-aid'
    | 'help-requests'
    | 'hotel'
    | 'scanner'
    | 'schedule'
    | 'security'
    | 'ticket';

/**
 * Bitflag indicating an activity is hidden from public visitors.
 */
export const kSearchActivityHiddenFlag = 1;

/**
 * Search tuning parameters loaded from server settings.
 */
export interface SearchIndexConfig {
    fuzziness: number;
    limit: number;
    minimumScore: number;
}

/**
 * Compact tuple-based search index payload returned by `GET /schedule/[event]/search`.
 */
export interface SearchIndexPayload {
    config: SearchIndexConfig;
    activities: [ id: number, title: string, location: string, flags: number, lastEndMs: number ][];
    areas: [ id: number, name: string, locationCount: number ][];
    dutyBookEntries: [
        id: number,
        label: string,
        plainText: string,
        teamSlug: string,
        teamName: string,
        teamColour: string,
        teamColourDark: string,
        hidden: 0 | 1,
    ][];
    knowledgeCategories: [ id: number, title: string, icon: string, limited: 0 | 1 ][];
    knowledgeQuestions: [
        categoryId: number,
        questionId: string,
        question: string,
        categoryTitle: string,
        limited: 0 | 1,
        plainAnswer: string,
    ][];
    locations: [ id: number, name: string, areaName: string, singleActivityId?: number ][];
    shifts: [
        activityId: number,
        name: string,
        teamName: string,
        teamColour: string,
        teamColourDark: string,
    ][];
    shortcuts: [ segment: string, label: string, subtitle: string, icon: SearchShortcutIcon ][];
    teams: [
        slug: string,
        name: string,
        volunteerCount: number,
        teamColour: string,
        teamColourDark: string,
        singleTeam: 0 | 1,
    ][];
    vendors: [ id: number, name: string, team: 'first-aid' | 'security' ][];
    volunteers: [ id: number, name: string, subtitle: string, avatar?: string ][];
}

/**
 * Ranked search result projected for rendering in the schedule search overlay.
 */
export interface SearchResultItem {
    avatar?: string;
    hidden?: boolean;
    href: string;
    icon?: string;
    id: string;
    label: string;
    limited?: boolean;
    matchSource: 'answer' | 'label' | 'subtitle';
    score: number;
    subtitle: string;
    teamColour?: string;
    teamColourDark?: string;
    type: SearchResultType;
}
