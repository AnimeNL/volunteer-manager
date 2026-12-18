// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { VolunteerAccess } from '../lib/access/VolunteerAccess';
import { buildTestEventState } from '@lib/test/eventState';
import { createEncryptedColumnType } from '@lib/database/ColumnCrypto';
import type { TypeAdapterValueFromDBContext } from 'ts-sql-query';
import { spyOnAuthUser } from '@lib/test/authMock';
import { spyOnInvalidateCache } from '@lib/test/cacheCapture';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { updateVolunteerNotesAction } from './VolunteerNotesActions';

const mockInvalidateCache = spyOnInvalidateCache();
const mockLogRecord = spyOnRecordedLogs();
const mockRequireAuth = vi.fn();
spyOnAuthUser({ id: 42, firstName: 'Lead', name: 'Lead Volunteer' });

vi.mock('../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireAuth(...args),
}));

describe('VolunteerNotesActions', () => {
    const mockConnection = useMockConnection();

    function setupAccess(editableTeamSlugs: string[]) {
        const access = new AccessControl({
            grants: editableTeamSlugs.map(team => ({
                permission: 'volunteers.participation',
                operation: 'update',
                event: '2026',
                team,
            })),
        });

        const eventState = buildTestEventState({
            teams: [
                { id: 1, slug: 'crew', title: 'Crew' },
                { id: 3, slug: 'stewards', title: 'Stewards' },
            ],
            volunteers: [
                { id: 20, participations: [ { teamId: 1, roleId: 1 }, { teamId: 3, roleId: 1 } ] },
            ],
            boundaryHours: { beforeStart: 0, afterEnd: 0 },
        });

        mockRequireAuth.mockResolvedValue({
            access,
            event: { id: 7, shortName: 'AnimeCon 2026', slug: '2026' },
            eventState,
            user: { id: 42 },
            volunteers: new VolunteerAccess(eventState, 42, access),
        });
    }

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('updates multiple teams, trims/clears blank notes, and invalidates cache once', async () => {
        setupAccess([ 'crew', 'stewards' ]);

        const executedParams: unknown[][] = [];
        mockConnection.expect('beginTransaction', () => undefined);
        mockConnection.expect('update', (_query, params) => {
            executedParams.push(params);
            return 1;
        });
        mockConnection.expect('update', (_query, params) => {
            executedParams.push(params);
            return 1;
        });
        mockConnection.expect('commit', () => undefined);

        const result = await updateVolunteerNotesAction({
            event: '2026',
            userId: 20,
            updates: [
                { team: 'crew', notes: '  Has venue keys  ' },
                { team: 'stewards', notes: '   ' },
            ],
        });

        expect(result).toEqual({ success: true });
        expect(executedParams[0][0]).toBeInstanceOf(Buffer);
        const notesType = createEncryptedColumnType({
            table: 'users_events',
            column: 'registration_notes',
            keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_VOLUNTEERS',
            typeName: 'EncryptedUsersEventsRegistrationNotes',
        });
        expect(notesType.transformValueFromDB(
            executedParams[0][0],
            { requestedType: { type: 'EncryptedUsersEventsRegistrationNotes' } } as unknown as
                TypeAdapterValueFromDBContext,
            {
                transformValueFromDB: v => v,
                transformValueToDB: v => v,
                transformPlaceholder: () => '',
                transformProjection: sql => sql,
            })).toBe('Has venue keys');
        expect(executedParams[1]).toContain(null);
        expect(mockInvalidateCache).toHaveBeenCalledTimes(1);
        expect(mockInvalidateCache).toHaveBeenCalledWith(
            'event.volunteer', { eventId: 7, userId: 20 });
        expect(mockLogRecord).toHaveBeenCalledTimes(2);
    });

    it('performs no database writes if any target team fails authorization', async () => {
        setupAccess([ 'crew' ]);

        await expect(updateVolunteerNotesAction({
            event: '2026',
            userId: 20,
            updates: [
                { team: 'crew', notes: 'Allowed' },
                { team: 'stewards', notes: 'Denied' },
            ],
        })).rejects.toThrow(/403/);

        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });
});
