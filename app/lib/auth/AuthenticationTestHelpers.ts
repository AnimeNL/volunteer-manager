// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { AuthenticationResult } from './AuthenticationContext';
import type { User } from './User';
import type { useMockConnection } from '@lib/database/ConnectionMock';
import { AccessControl } from './access/AccessControl';

/**
 * Parameters that can be provided when building an authentication context. All missing information
 * will be substituted with default values, and is not required to be given.
 */
interface BuildAuthenticationContextParams {
    access?: ConstructorParameters<typeof AccessControl>[0];
    user?: Partial<User>;
    events?: Map</* eventSlug= */ string, /* teamSlugs= */ ReadonlySet<string>>;
}

/**
 * Builds a new instance of an AuthenticationContext, for testing purposes. All fields are optional
 * and will be substituted with default values.
 */
export function buildAuthenticationContext(params?: BuildAuthenticationContextParams) {
    params = params ?? {};
    return {
        access: new AccessControl(params.access ?? { /* empty */ }),
        user: {
            id: 2000000,
            username: 'joe@example.com',
            name: 'Joe Example',
            nameOrFirstName: 'Joe',
            firstName: 'Joe',
            lastName: 'Example',
            avatarUrl: undefined,

            ...params.user,
        },
        events: params.events ?? new Map,
    };
}

/**
 * Builds an administrator `AuthenticationContext` with wildcard event and team scope.
 */
export function buildAdminContext(
    grants: NonNullable<BuildAuthenticationContextParams['access']>['grants'],
    user?: Partial<User>)
{
    return buildAuthenticationContext({
        access: {
            grants,
            events: '*',
            teams: '*',
        },
        user: {
            id: 42,
            firstName: 'Admin',
            lastName: 'User',
            name: 'Admin User',
            nameOrFirstName: 'Admin',
            username: 'admin@animecon.nl',
            ...user,
        },
    });
}

type MockConnection = ReturnType<typeof useMockConnection>;

/**
 * Expects an authentication query on the given `mockConnection`, to which we'll respond with the
 * `authenticationResult` when given. Default values will be used for all data.
 */
export function expectAuthenticationQuery(
    mockConnection: MockConnection, authenticationResult?: Partial<AuthenticationResult>): void
{
    mockConnection.expect('selectOneRow', (query: string, params: any[]): AuthenticationResult => ({
        // UserAuthenticationContext.events:
        events: [],

        // UserAuthenticationContext.user:
        userId: 2000000,
        username: 'joe@example.com',
        name: 'Joe Example',
        firstName: 'Joe',
        lastName: 'Example',
        avatarFileHash: undefined,

        ...authenticationResult
    }));
}
