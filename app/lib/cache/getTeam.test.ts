// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Cache } from './Cache';
import { getTeam } from './getTeam';
import { invalidateCache } from './invalidateCache';
import { useMockConnection } from '@lib/database/ConnectionMock';

describe('getTeam', () => {
    const mockConnection = useMockConnection();
    const teamCache = Cache.getInstance('TeamCache');
    const urlSlugCache = Cache.getInstance('UrlSlugs');

    beforeEach(() => {
        teamCache.clear();
        urlSlugCache.clear();
    });

    it('should not cache missing teams', async () => {
        mockConnection.expect('selectOneRow');

        const result = await getTeam('non-existent');
        expect(result).toBeUndefined();
        expect(teamCache.has('non-existent')).toBeFalsy();
    });

    it('should safely handle invalidation when a null entry is cached', () => {
        teamCache.set('missing-slug', null as any);

        expect(() => invalidateCache('team', { teamSlug: 'missing-slug' })).not.toThrow();
        expect(teamCache.has('missing-slug')).toBeFalsy();
    });
});
