// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

/**
 * Redirects event-less `/schedule2/help-request` requests back to the homepage; a help request ID
 * is required to resolve the target event.
 */
export default async function EventlessHelpRequestPage() {
    redirect('/');
}
