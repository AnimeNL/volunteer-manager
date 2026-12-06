// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Metadata } from 'next';

import { RcsVerifyClient } from './RcsVerifyClient';

/**
 * The <RcsVerifyPage> component hosts a carrier demonstration workflow for RCS registration,
 * allowing reviewers to verify access, opt in a phone number, trigger an example reminder, and
 * opt out again.
 */
export default function RcsVerifyPage() {
    return <RcsVerifyClient />;
}

export const metadata: Metadata = {
    title: 'RCS Verification | AnimeCon Volunteering Teams',
    robots: {
        index: false,
        follow: false,
    },
};
