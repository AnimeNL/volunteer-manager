// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { SvgIconComponent } from '@mui/icons-material';
import LocalHospitalOutlinedIcon from '@mui/icons-material/LocalHospitalOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';

import type { IconBadgeTone } from '../components/IconBadge';
import type { VendorTeam } from '@lib/database/Types';

import { kVendorTeam } from '@lib/database/Types';
import { kVendorTitles } from '../lib/vendorMetadata';

/**
 * UI presentation metadata (icon, badge tone, title, and description) for each supported vendor
 * team.
 */
export const kVendorPresentation: Record<VendorTeam, {
    description: string;
    icon: SvgIconComponent;
    title: string;
    tone: IconBadgeTone;
}> = {
    [kVendorTeam.FirstAid]: {
        description: 'On-site schedule for First Aid personnel.',
        icon: LocalHospitalOutlinedIcon,
        title: kVendorTitles[kVendorTeam.FirstAid],
        tone: 'error',
    },
    [kVendorTeam.Security]: {
        description: 'On-site schedule for Security personnel.',
        icon: ShieldOutlinedIcon,
        title: kVendorTitles[kVendorTeam.Security],
        tone: 'info',
    },
};
