// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';

import ButtonBase from '@mui/material/ButtonBase';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import { Avatar } from '@components/Avatar';
import { LazyAvatarEditor } from '@components/LazyAvatarEditor';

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
 * Client-side editable avatar for a volunteer's schedule header with a Material Design 3
 * expressive tonal squircle edit chip, uploading replacements via `updateAvatarAction()` and
 * refreshing the route on success.
 */
export function VolunteerAvatar(props: VolunteerAvatarProps) {
    const { avatar, name, userId } = props;
    const router = useRouter();

    const [ editorOpen, setEditorOpen ] = useState(false);

    const handleAvatarChange = useCallback(async (blob: Blob) => {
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

    }, [ router, userId ]);

    return (
        <>
            <Tooltip title="Change avatar">
                <AvatarButton
                    aria-label={`Change avatar for ${name}`}
                    onClick={() => setEditorOpen(true)}>
                    <Avatar src={avatar}>{name}</Avatar>
                    <EditSquircleBadge aria-hidden="true" data-avatar-badge>
                        <EditOutlinedIcon fontSize="inherit" />
                    </EditSquircleBadge>
                </AvatarButton>
            </Tooltip>
            <LazyAvatarEditor
                open={editorOpen}
                requestClose={() => setEditorOpen(false)}
                requestUpload={handleAvatarChange}
                src={avatar}
                title="Upload a new avatar" />
        </>
    );
}

const EditSquircleBadge = styled('span')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.secondary.main,
        borderRadius: 6,
        bottom: -2,
        boxShadow: `0 0 0 2px ${palette.background.default}`,
        color: palette.secondary.contrastText,
        display: 'inline-flex',
        fontSize: theme.typography.caption.fontSize,
        height: 18,
        justifyContent: 'center',
        pointerEvents: 'none',
        position: 'absolute',
        right: -2,
        transition: theme.transitions.create([ 'background-color', 'color' ], {
            duration: theme.transitions.duration.shorter,
        }),
        width: 18,

        [theme.breakpoints.up('md')]: {
            boxShadow: `0 0 0 2px ${palette.m3.sheet}`,
        },
    };
});

const AvatarButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        borderRadius: '50%',
        display: 'inline-flex',
        position: 'relative',

        '&:hover [data-avatar-badge], &:focus-visible [data-avatar-badge]': {
            backgroundColor: palette.primary.main,
            color: palette.primary.contrastText,
        },
    };
});
