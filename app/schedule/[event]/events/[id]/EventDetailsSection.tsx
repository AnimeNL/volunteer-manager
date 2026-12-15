// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import type { Theme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Stack from '@mui/material/Stack';
import SubjectOutlinedIcon from '@mui/icons-material/SubjectOutlined';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { mixColor } from '../../lib/scheduleStyles';

/**
 * Props accepted by the `<EventDetailsSection>` component.
 */
interface EventDetailsSectionProps {
    adultsOnly?: boolean;
    description?: string;
    maxVisitors?: number;
    url?: string;
}

/**
 * Displays inline event details (description, capacity, age restriction, and website link) in a
 * native Material Design 3 conjoined list.
 */
export function EventDetailsSection(props: EventDetailsSectionProps) {
    const { adultsOnly, description, maxVisitors, url } = props;

    if (!description && !maxVisitors && !adultsOnly && !url)
        return null;

    return (
        <ScheduleSection title="Details">
            { !!description && <DescriptionRow description={description} /> }
            { !!maxVisitors &&
                <ScheduleListRow
                    leading={<GroupsOutlinedIcon fontSize="small" sx={{ color: 'text.secondary' }} />}
                    title="Capacity"
                    trailing={`Max ${maxVisitors} visitors`} /> }
            { !!adultsOnly &&
                <ScheduleListRow
                    leading={<ErrorOutlineOutlinedIcon fontSize="small" color="error" />}
                    title="Age restriction"
                    trailing={<AdultsOnlyChip label="18+ Adults only" size="small" />} /> }
            { !!url &&
                <WebsiteRowButton
                    component="a"
                    href={url}
                    rel="noopener noreferrer"
                    target="_blank">
                    <Stack
                        direction="row"
                        spacing={1.5}
                        sx={{ alignItems: 'center', minWidth: 0 }}>
                        <LanguageOutlinedIcon fontSize="small" />
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            AnimeCon website
                        </Typography>
                    </Stack>
                    <OpenInNewIcon fontSize="small" />
                </WebsiteRowButton> }
        </ScheduleSection>
    );
}

/**
 * Tappable description row clamping long descriptions to 3 lines with a subtle expand chevron.
 */
function DescriptionRow(props: { description: string }) {
    const { description } = props;

    const [ expanded, setExpanded ] = useState(false);
    const [ canExpand, setCanExpand ] = useState(false);
    const textRef = useRef<HTMLParagraphElement | null>(null);

    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            const element = textRef.current;
            if (element && !expanded)
                setCanExpand(element.scrollHeight > element.clientHeight + 1);
        });

        return () => cancelAnimationFrame(frame);
    }, [ expanded ]);

    const isExpandable = canExpand || expanded;

    const content = (
        <>
            <SubjectOutlinedIcon
                fontSize="small"
                sx={{ color: 'text.secondary', flexShrink: 0, mt: 0.25 }} />
            <DescriptionText
                ref={textRef}
                color="textSecondary"
                expanded={expanded}
                variant="body2">
                {description}
            </DescriptionText>
            { isExpandable &&
                <ExpandChevron expanded={expanded} fontSize="small" /> }
        </>
    );

    if (!isExpandable)
        return <DescriptionRowStatic>{content}</DescriptionRowStatic>;

    return (
        <DescriptionRowButton
            aria-expanded={expanded}
            onClick={() => setExpanded(prev => !prev)}>
            {content}
        </DescriptionRowButton>
    );
}

function descriptionRowStyles(theme: Theme) {
    return {
        alignItems: 'flex-start',
        display: 'flex',
        gap: theme.spacing(1.5),
        padding: theme.spacing(1.125, 1.5),
        width: '100%',
    };
}

const DescriptionRowStatic = styled(Box)(({ theme }) => descriptionRowStyles(theme));

const DescriptionRowButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        ...descriptionRowStyles(theme),
        textAlign: 'left',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        '&:hover': {
            backgroundColor: palette.action.hover,
        },
    };
});

const DescriptionText = styled(Typography, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ expanded }) => ({
    flex: '1 1 auto',
    minWidth: 0,
    whiteSpace: 'pre-line',
    ...(!expanded ? {
        display: '-webkit-box',
        overflow: 'hidden',
        WebkitBoxOrient: 'vertical',
        WebkitLineClamp: 3,
    } : undefined),
}));

const ExpandChevron = styled(KeyboardArrowDownIcon, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ expanded, theme }) => ({
    color: (theme.vars || theme).palette.text.secondary,
    flexShrink: 0,
    marginTop: theme.spacing(0.125),
    transform: expanded ? 'rotate(180deg)' : 'none',
    transition: theme.transitions.create('transform', {
        duration: theme.transitions.duration.shorter,
    }),
}));

const AdultsOnlyChip = styled(Chip)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.error.main, 16),
        color: palette.error.main,
    };
});

const WebsiteRowButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        alignItems: 'center',
        color: palette.primary.main,
        display: 'flex',
        gap: theme.spacing(1.5),
        justifyContent: 'space-between',
        padding: theme.spacing(1.125, 1.5),
        textDecoration: 'none',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',
        '&:hover': {
            backgroundColor: palette.action.hover,
        },
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<object>>;
