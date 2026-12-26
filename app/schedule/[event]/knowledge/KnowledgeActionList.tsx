// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { KnowledgeAction } from './knowledgeActions';
import { IconBadge } from '../components/IconBadge';
import { kReducedMotionNone, mixColor } from '../lib/scheduleStyles';

function renderActionIcon(type: KnowledgeAction['type']): React.ReactNode {
    switch (type) {
        case 'email':
            return <EmailOutlinedIcon fontSize="small" />;
        case 'info':
            return <InfoOutlinedIcon fontSize="small" />;
        case 'location':
            return <LocationOnOutlinedIcon fontSize="small" />;
        case 'map':
            return <MapOutlinedIcon fontSize="small" />;
        case 'phone':
            return <PhoneOutlinedIcon fontSize="small" />;
        case 'schedule':
            return <CalendarTodayOutlinedIcon fontSize="small" />;
        case 'ticket':
            return <ConfirmationNumberOutlinedIcon fontSize="small" />;
        case 'link':
            return <LinkOutlinedIcon fontSize="small" />;
    }
}

/**
 * Props accepted by `<KnowledgeActionList>`.
 */
interface KnowledgeActionListProps {
    /** Extracted action links to display beneath a Knowledge Base answer. */
    actions: readonly KnowledgeAction[];
}

/**
 * Renders extracted FAQ action directives as a compact Material Design 3 surface strip with
 * tonal icon squircles, destination hints, and trailing navigation indicators.
 */
export function KnowledgeActionList(props: KnowledgeActionListProps) {
    const { actions } = props;

    return (
        <ActionStrip spacing={0.25}>
            { actions.map((action, index) => {
                const isInternal = action.url.startsWith('/');
                const content = (
                    <>
                        <IconBadge size="sm">{renderActionIcon(action.type)}</IconBadge>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography noWrap variant="subtitle2">
                                {action.label}
                            </Typography>
                            { !!action.subtitle &&
                                <Typography
                                    color="textSecondary"
                                    noWrap
                                    sx={{ display: 'block' }}
                                    variant="caption">
                                    {action.subtitle}
                                </Typography> }
                        </Box>
                        { action.external &&
                            <OpenInNewOutlinedIcon
                                fontSize="small"
                                sx={{ color: 'text.secondary', flexShrink: 0 }} /> }
                        { !action.external &&
                            <ChevronRightIcon
                                fontSize="small"
                                sx={{ color: 'text.secondary', flexShrink: 0 }} /> }
                    </>
                );

                const key = `${action.type}:${action.url}:${index}`;
                if (isInternal) {
                    return (
                        <ActionRow key={key} component={Link} href={action.url}>
                            {content}
                        </ActionRow>
                    );
                }

                return (
                    <ActionRow
                        key={key}
                        component="a"
                        href={action.url}
                        rel={action.external ? 'noopener noreferrer' : undefined}
                        target={action.external ? '_blank' : undefined}>
                        {content}
                    </ActionRow>
                );
            }) }
        </ActionStrip>
    );
}

const ActionStrip = styled(Stack)(({ theme }) => ({
    borderRadius: theme.shape.borderRadius,
    overflow: 'hidden',
}));

const ActionRow = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.m3.sheet, 74, palette.background.paper),
        color: palette.text.primary,
        display: 'flex',
        gap: theme.spacing(1.25),
        padding: theme.spacing(1, 1.25),
        textAlign: 'left',
        textDecoration: 'none',
        transition: theme.transitions.create([ 'background-color', 'transform' ], {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',
        '&:hover': { backgroundColor: palette.m3.sheet },
        '&:active': { transform: 'scale(0.99)' },
        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(palette.m3.sheet, 45, palette.background.paper),
            '&:hover': {
                backgroundColor: mixColor(palette.m3.sheet, 62, palette.background.paper),
            },
        }),
        ...kReducedMotionNone,
        '@media (prefers-reduced-motion: reduce)': {
            '&:active': { transform: 'none' },
        },
    };
}) as ExtendButtonBase<ButtonBaseTypeMap>;
