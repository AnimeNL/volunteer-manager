// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { headers } from 'next/headers';

import type { PaletteMode } from '@mui/material/styles';

import type { EnvironmentPurpose } from '@lib/database';

import { Cache } from '@lib/cache';
import db, { tEnvironments, tTeams } from '@lib/database';

/**
 * Type to narrow the domain of an environment, which must have a TLD.
 */
export type EnvironmentDomain = `${string}.${string}`;

/**
 * Describes the environment in which the Volunteer Manager has been loaded, as determined by its
 * domain name. The environment contains basic display information, and hosts any number of teams.
 *
 * The AnimeCon Volunteer Manager is a multi-tenant system that hosts individual portals for certain
 * teams, or groups of teams, as it's important for some groups to either maintain their identity,
 * or maintain separation from other groups for organsiational reasons.
 */
export interface Environment {
    /**
     * Unique ID of this environment as it exists in the database.
     */
    id: number;

    /**
     * Theme colours assigned to the environment, which decide the manager's appearance.
     */
    colours: { [key in PaletteMode]: string };

    /**
     * Description of the environment representing its purpose in slightly more words than its
     * title. Will be presented to visitors on the landing page.
     */
    description: string;

    /**
     * Domain name (e.g. "animecon.team") that represents this environment.
     */
    domain: EnvironmentDomain;

    /**
     * Purpose that the environment fulfils, i.e. what should happen when you visit the domain?
     */
    purpose: EnvironmentPurpose;

    /**
     * URL-safe slugs of the teams that are hosted by this environment. Any number (0-...) is valid.
     */
    teams: string[];

    /**
     * Title of the environment (e.g. "Volunteering Crew") representing its purpose.
     */
    title: string;
}

/**
 * Loads the environment configuration from the database, which will then be stored in the cache so
 * that it can be quickly accessed thereafter.
 */
async function loadCachedEnvironmentsFromDatabase() {
    const cache = Cache.getInstance('Environments');
    const cached = cache.get();
    if (cached && cached.length > 0)
        return cached;

    const teamsJoin = tTeams.forUseInLeftJoin();

    const environments = await db.selectFrom(tEnvironments)
        .leftJoin(teamsJoin)
            .on(teamsJoin.teamEnvironmentId.equals(tEnvironments.environmentId)
                .and(teamsJoin.teamDeleted.isNull()))
        .where(tEnvironments.environmentDeleted.isNull())
        .select({
            id: tEnvironments.environmentId,
            colours: {
                dark: tEnvironments.environmentColourDarkMode,
                light: tEnvironments.environmentColourLightMode,
            },
            description: tEnvironments.environmentDescription,
            domain: tEnvironments.environmentDomain,
            purpose: tEnvironments.environmentPurpose,
            teams: db.aggregateAsArrayOfOneColumn(teamsJoin.teamSlug),
            title: tEnvironments.environmentTitle,
        })
        .groupBy(tEnvironments.environmentId)
        .executeSelectMany();

    const mapped = environments.map(environment => ({
        ...environment,
        domain: environment.domain as EnvironmentDomain,
    }));

    if (mapped.length > 0)
        cache.set(mapped);

    return mapped;
}

/**
 * Determines what the current environment is based on the origin that content is being served from.
 * Will return "undefined" in case no appropriate environment can be found.
 */
export async function determineEnvironment(): Promise<Environment | undefined> {
    const requestHeaders = await headers();
    const requestOrigin =
        /* dev environment= */ process.env.APP_ENVIRONMENT_OVERRIDE ??
        /* production server= */ requestHeaders.get('Host');

    const environments = await loadCachedEnvironmentsFromDatabase() || [];

    for (const environment of environments) {
        if (requestOrigin?.endsWith(environment.domain))
            return environment;
    }

    return undefined;
}
