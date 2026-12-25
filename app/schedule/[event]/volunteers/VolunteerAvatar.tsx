// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';

import { Avatar } from '@components/Avatar';

import { updateAvatarAction } from '@lib/auth/actions';

/**
 * Props accepted by the `<VolunteerAvatar>` component.
 */
interface VolunteerAvatarProps {
    avatar?: string;
    name: string;
    userId: number;
}

/**
 * Client-side editable avatar for a volunteer's schedule header, uploading replacements via
 * `updateAvatarAction()` and refreshing the route on success.
 */
export function VolunteerAvatar(props: VolunteerAvatarProps) {
    const { avatar, name, userId } = props;
    const router = useRouter();

    const handleAvatarChange = async (blob: Blob) => {
        try {
            const formData = new FormData();
            formData.set('avatar', blob);
            formData.set('overrideUserId', `${userId}`);

            const response = await updateAvatarAction(formData);
            if (response.success)
                router.refresh();

            return response.success;

        } catch (error) {
            console.error('Unable to upload a new avatar:', error);
        }

        return false;
    };

    return (
        <Avatar
            editable
            onChange={handleAvatarChange}
            src={avatar}
            sx={{ height: 46, width: 46 }}>
            {name}
        </Avatar>
    );
}
