// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import { styled } from '@mui/material/styles';

import { ExpandableScheduleGroup,
    ExpandableScheduleRow } from '../../components/ExpandableScheduleRow';

/**
 * Provides a single `?q=<id>` Nuqs query-state subscription for all `<KnowledgeQuestionItem>`
 * children in a Knowledge Base category list.
 */
export function KnowledgeQuestionList(props: React.PropsWithChildren) {
    return (
        <ExpandableScheduleGroup queryParam="q">
            {props.children}
        </ExpandableScheduleGroup>
    );
}

/**
 * Props accepted by the `<KnowledgeQuestionItem>` component.
 */
interface KnowledgeQuestionItemProps {
    id: string;
    question: string;
}

/**
 * Expandable Knowledge Base Q&A row rendered inside `<KnowledgeQuestionList>`, delegating
 * accordion state and scroll-into-view to `<ExpandableScheduleRow>`.
 */
export function KnowledgeQuestionItem(
    props: React.PropsWithChildren<KnowledgeQuestionItemProps>)
{
    const { children, id, question } = props;

    return (
        <ExpandableScheduleRow
            id={id}
            queryValue={id}
            title={
                <Box component="span" sx={{ whiteSpace: 'normal' }}>
                    {question}
                </Box>
            }>
            <Box sx={{ px: 1.5, pb: 1.75, pt: 0.25 }}>
                <AnswerAccent>
                    {children}
                </AnswerAccent>
            </Box>
        </ExpandableScheduleRow>
    );
}

const AnswerAccent = styled(Box)(({ theme }) => ({
    borderLeft: `2px solid ${(theme.vars || theme).palette.primary.main}`,
    paddingLeft: theme.spacing(1.5),
}));
