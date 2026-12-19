// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

export type { AuthenticationContext, UserAuthenticationContext }
    from './AuthenticationContextTypes';
export type { User } from './User';

export { and, or, requireAuthentication, requireAuthenticationWithEvent,
    requireAuthenticationWithEventAndTeam, requireVolunteerAuthentication,
    requireVolunteerAuthenticationWithEvent, requireVolunteerAuthenticationWithEventAndTeam }
    from './RequireAuthentication';
export { checkRateLimit } from './RateLimit';
export { createPasswordResetToken, createUserAccessCode, isUsernameAvailable } from './AccountStore';
export { getAuthenticationContext, getAuthenticationContextForUserId, impersonateUser,
    requireAuthenticationContext } from './AuthenticationContext';
export { getDisplayId, setDisplayId } from './DisplaySession';
export { revokeAllUserSessions, revokeUserSession } from './SessionStore';
