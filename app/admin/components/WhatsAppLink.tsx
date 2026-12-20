// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { SxProps, Theme } from '@mui/material/styles';
import MuiLink from '@mui/material/Link';
import Typography from '@mui/material/Typography';

/**
 * Builds a `https://wa.me/` deep link pre-populated with `message` for `phoneNumber`.
 */
export function buildWhatsAppLink(phoneNumber: string, message: string): string {
    const params = new URLSearchParams();
    params.set('text', message);

    return `https://wa.me/${phoneNumber.replace(/^\+/, '')}?${params.toString()}`;
}

/**
 * Displays the confirmation link prompt after a manual WhatsApp message has been prepared.
 */
export function WhatsAppLinkPrompt(props: {
    href: string;
    label?: string;
    sx?: SxProps<Theme>;
}) {
    return (
        <Typography variant="body2" sx={props.sx ?? { mt: 2 }}>
            <strong>Now click on this link! </strong>
            <MuiLink href={props.href} target="_blank" rel="noopener noreferrer">
                {props.label ?? 'Send a WhatsApp message'}
            </MuiLink>
        </Typography>
    );
}
