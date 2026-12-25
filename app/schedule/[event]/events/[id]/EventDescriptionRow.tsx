// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import type { Theme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import SubjectOutlinedIcon from '@mui/icons-material/SubjectOutlined';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { ExpandChevron } from '../../components/ScheduleRowPrimitives';

/**
 * Tappable description row clamping long descriptions to 3 lines with a subtle expand chevron.
 */
export function EventDescriptionRow(props: { description: string }) {
    const { description } = props;

    const [ expanded, setExpanded ] = useState(false);
    const [ canExpand, setCanExpand ] = useState(false);
    const textRef = useRef<HTMLParagraphElement | null>(null);

    useEffect(() => {
        if (expanded || !description)
            return;

        const element = textRef.current;
        if (!element)
            return;

        const measure = () => setCanExpand(element.scrollHeight > element.clientHeight + 1);
        const frame = requestAnimationFrame(measure);
        const observer = typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver(measure)
            : undefined;
        observer?.observe(element);

        return () => {
            cancelAnimationFrame(frame);
            observer?.disconnect();
        };
    }, [ description, expanded ]);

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
                <ExpandChevron expanded={expanded} fontSize="small" sx={{ mt: 0.125 }} /> }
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

const DescriptionRowButton = styled(ButtonBase)(({ theme }) => ({
    ...descriptionRowStyles(theme),
    textAlign: 'left',
    transition: theme.transitions.create('background-color', {
        duration: theme.transitions.duration.shorter,
    }),
    '&:hover': {
        backgroundColor: (theme.vars || theme).palette.action.hover,
    },
}));

const DescriptionText = styled(Typography, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ expanded }) => ({
    flex: '1 1 auto',
    minWidth: 0,
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-line',
    ...(!expanded ? {
        display: '-webkit-box',
        overflow: 'hidden',
        WebkitBoxOrient: 'vertical',
        WebkitLineClamp: 3,
    } : undefined),
}));
