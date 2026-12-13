// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import IconButton from '@mui/material/IconButton';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import Tooltip from '@mui/material/Tooltip';

/**
 * Props accepted by the `<MapLinkButton>` component.
 */
interface MapLinkButtonProps {
    href: string;
    label: string;
    size?: 'medium' | 'small';
}

/**
 * Reusable map navigation icon button for schedule portal headers and overview shift cards.
 */
export function MapLinkButton(props: MapLinkButtonProps) {
    const { href, label, size = 'medium' } = props;

    return (
        <Tooltip title={label}>
            <IconButton
                aria-label={label}
                color="primary"
                component={Link}
                href={href}
                size={size}>
                <MapOutlinedIcon fontSize={size === 'small' ? 'small' : 'medium'} />
            </IconButton>
        </Tooltip>
    );
}
