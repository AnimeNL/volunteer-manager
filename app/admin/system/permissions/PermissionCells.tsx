// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import FingerprintIcon from '@mui/icons-material/Fingerprint';
import Tooltip from '@mui/material/Tooltip';
import WarningOutlinedIcon from '@mui/icons-material/WarningOutlined';

/**
 * Header for the column that indicates whether a permission is dangerous.
 */
export function DangerousHeader() {
    return (
        <Tooltip title="Is this a dangerous permission?">
            <WarningOutlinedIcon color="primary" fontSize="small" />
        </Tooltip>
    );
}

/**
 * Cell to visualise whether a permission is considered dangerous.
 */
export function DangerousCell(props: { row: { warning?: boolean } }) {
    if (props.row.warning === true) {
        return (
            <Tooltip title="Dangerous permission">
                <WarningOutlinedIcon color="error" fontSize="small" />
            </Tooltip>
        );
    } else if (props.row.warning === false) {
        return (
            <Tooltip title="Standard permission">
                <CheckCircleOutlinedIcon color="success" fontSize="small" />
            </Tooltip>
        );
    }

    return null;
}

/**
 * Header for the column that indicates whether a permission requires a passkey.
 */
export function PasskeyHeader() {
    return (
        <Tooltip title="Does this permission require a passkey?">
            <FingerprintIcon color="primary" fontSize="small" />
        </Tooltip>
    );
}

/**
 * Cell to visualise whether a permission requires a passkey-authenticated session.
 */
export function PasskeyCell(props: { row: { requirePasskey?: boolean } }) {
    if (props.row.requirePasskey === true) {
        return (
            <Tooltip title="Passkey required">
                <FingerprintIcon color="warning" fontSize="small" />
            </Tooltip>
        );
    } else if (props.row.requirePasskey === false) {
        return (
            <Tooltip title="Any session">
                <FingerprintIcon color="disabled" fontSize="small" />
            </Tooltip>
        );
    }

    return null;
}
