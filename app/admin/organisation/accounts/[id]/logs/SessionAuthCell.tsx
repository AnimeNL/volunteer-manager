// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import FingerprintIcon from '@mui/icons-material/Fingerprint';
import Tooltip from '@mui/material/Tooltip';

/**
 * Header for the column that indicates whether a session was authenticated with a passkey.
 */
export function SessionPasskeyHeader() {
    return (
        <Tooltip title="Authenticated using a passkey?">
            <FingerprintIcon color="primary" fontSize="small" />
        </Tooltip>
    );
}

/**
 * Cell to visualise whether an active session was authenticated using a passkey.
 */
export function SessionPasskeyCell(props: { row: { passkey: boolean } }) {
    if (props.row.passkey) {
        return (
            <Tooltip title="Authenticated with a passkey">
                <FingerprintIcon color="success" fontSize="small" />
            </Tooltip>
        );
    }

    return (
        <Tooltip title="Signed in without a passkey">
            <FingerprintIcon color="disabled" fontSize="small" />
        </Tooltip>
    );
}
