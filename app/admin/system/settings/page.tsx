// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type React from 'react';

import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CelebrationOutlinedIcon from '@mui/icons-material/CelebrationOutlined';
import DesktopWindowsOutlinedIcon from '@mui/icons-material/DesktopWindowsOutlined';
import GraphicEqIcon from '@mui/icons-material/GraphicEq';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import ToggleOnOutlinedIcon from '@mui/icons-material/ToggleOnOutlined';

import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { SettingSection } from './SettingSection';
import { SettingUtilitiesSection } from './SettingUtilitiesSection';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { readSettings } from '@lib/Settings';
import { requireAuthentication } from '@lib/auth';

import { kSettingsConfiguration } from './SettingConfiguration';

/**
 * Icons rendered for each settings section.
 */
const kSectionIcons: Record<keyof typeof kSettingsConfiguration, React.ReactNode> = {
    'General settings': <GraphicEqIcon />,
    'Display settings': <DesktopWindowsOutlinedIcon />,
    'Event settings': <CelebrationOutlinedIcon />,
    'Schedule: Dry run': <ScienceOutlinedIcon />,
    'Schedule: Reminders': <NotificationsActiveOutlinedIcon />,
    'Schedule: Features': <ToggleOnOutlinedIcon />,
    'Schedule: Display & behaviour': <CalendarMonthOutlinedIcon />,
    'Schedule: Search': <SearchOutlinedIcon />,
};

/**
 * The Settings page lists configurable settings part of the AnimeCon Volunteer Manager that are not
 * exposed through other parts of the system.
 */
export default async function SettingsPage() {
    await requireAuthentication('system.internals.settings');

    const settingKeys = Object.values(kSettingsConfiguration).flatMap(
        category => category.settings.map(entry => entry.setting));

    const settingValues = await readSettings(settingKeys);

    return (
        <>
            <Section icon={ <SettingsOutlinedIcon color="primary" /> } title="Settings"
                     breadcrumbs={[
                         { label: 'System', href: '/admin/system' },
                         { label: 'Settings' },
                     ]}>
                <SectionIntroduction>
                    The Volunteer Manager behaves the way it does because we want it to, but it's
                    possible for us to change our minds. Here's the tools.
                </SectionIntroduction>
            </Section>
            { Object.entries(kSettingsConfiguration).map(([ title, { description, settings } ]) =>
                <SettingSection key={title}
                                icon={kSectionIcons[title as keyof typeof kSettingsConfiguration]}
                                description={description} title={title}
                                settings={settings} values={settingValues} /> )}
            <SettingUtilitiesSection />
        </>
    );
}

export const generateMetadata = createGenerateMetadataFn('Settings', 'System');
