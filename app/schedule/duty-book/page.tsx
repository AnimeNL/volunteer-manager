// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

/**
 * Redirects event-less `/schedule2/duty-book` requests back to the homepage; an incident ID is
 * required to resolve the target event and team.
 */
export default async function EventlessDutyBookPage() {
    redirect('/');
}
