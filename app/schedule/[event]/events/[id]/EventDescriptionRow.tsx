// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import SubjectOutlinedIcon from '@mui/icons-material/SubjectOutlined';
import Typography from '@mui/material/Typography';

import { ExpandChevron } from '../../components/ScheduleRowPrimitives';

/** Tappable description row clamping long descriptions to 3 lines with a subtle expand chevron. */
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
    const baseSx = {
        alignItems: 'flex-start',
        display: 'flex',
        gap: 1.5,
        px: 1.5,
        py: 1.125,
        width: '100%',
    } as const;
    const content = (
        <>
            <SubjectOutlinedIcon
                fontSize="small"
                sx={{ color: 'text.secondary', flexShrink: 0 }} />
            <Typography
                ref={textRef}
                color="textSecondary"
                sx={{
                    flex: '1 1 auto',
                    lineHeight: '20px',
                    minWidth: 0,
                    overflowWrap: 'anywhere',
                    whiteSpace: 'pre-line',
                    ...(!expanded && {
                        display: '-webkit-box',
                        overflow: 'hidden',
                        WebkitBoxOrient: 'vertical',
                        WebkitLineClamp: 3,
                    }),
                }}
                variant="body2">
                {description}
            </Typography>
            { isExpandable && <ExpandChevron expanded={expanded} fontSize="small" /> }
        </>
    );

    if (!isExpandable)
        return <Box sx={baseSx}>{content}</Box>;

    return (
        <ButtonBase
            aria-expanded={expanded}
            onClick={() => setExpanded(prev => !prev)}
            sx={{
                ...baseSx,
                textAlign: 'left',
                transition: 'background-color 200ms cubic-bezier(0.4, 0, 0.2, 1)',
                '&:hover': { bgcolor: 'action.hover' },
            }}>
            {content}
        </ButtonBase>
    );
}
