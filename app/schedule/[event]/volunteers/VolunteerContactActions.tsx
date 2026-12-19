// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import IconButton from '@mui/material/IconButton';
import PhoneIcon from '@mui/icons-material/Phone';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

/**
 * Props accepted by the `<VolunteerContactActions>` component.
 */
interface VolunteerContactActionsProps {
    name: string;
    phoneNumber: string;
}

const kNonTelCharPattern = /[^\d+]/g;
const kNonDigitPattern = /[^\d]/g;

/**
 * Client-side contact action buttons (phone call and WhatsApp) for a volunteer's header. Kept in a
 * Client Component so MUI `<Tooltip>` clones its direct `<IconButton>` child on the client side
 * of the RSC boundary without a server/client hydration mismatch.
 */
export function VolunteerContactActions(props: VolunteerContactActionsProps) {
    const { name, phoneNumber } = props;
    const telNumber = phoneNumber.replace(kNonTelCharPattern, '');
    const whatsAppDigits = phoneNumber.replace(kNonDigitPattern, '');

    if (!telNumber && !whatsAppDigits)
        return null;

    return (
        <Stack direction="row" spacing={0.25}>
            { !!telNumber &&
                <Tooltip title="Give them a call">
                    <IconButton
                        aria-label={`Call ${name}`}
                        component="a"
                        href={`tel:${telNumber}`}>
                        <PhoneIcon />
                    </IconButton>
                </Tooltip> }
            { !!whatsAppDigits &&
                <Tooltip title="Send them a WhatsApp message">
                    <IconButton
                        aria-label={`Send ${name} a WhatsApp message`}
                        component="a"
                        href={`https://wa.me/${whatsAppDigits}`}
                        rel="noopener noreferrer"
                        target="_blank">
                        <WhatsAppIcon />
                    </IconButton>
                </Tooltip> }
        </Stack>
    );
}
