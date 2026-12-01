// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';

import { parseAsString, useQueryState } from 'nuqs';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { mixColor } from '../../lib/scheduleStyles';

/**
 * Shared accordion state lifted once per category list so individual `<KnowledgeQuestionItem>`
 * rows do not each subscribe to `useQueryState`.
 */
interface KnowledgeQuestionListContextValue {
    activeQuestion: string | null;
    toggleQuestion: (id: string) => void;
}

const KnowledgeQuestionListContext =
    createContext<KnowledgeQuestionListContextValue | undefined>(undefined);

/**
 * Provides a single `?q=<id>` Nuqs query-state subscription for all `<KnowledgeQuestionItem>`
 * children in a Knowledge Base category list.
 */
export function KnowledgeQuestionList(props: React.PropsWithChildren) {
    const [ activeQuestion, setActiveQuestion ] = useQueryState('q', parseAsString);

    const toggleQuestion = useCallback((id: string) => {
        void setActiveQuestion(current => (current === id ? null : id));
    }, [ setActiveQuestion ]);

    const value = useMemo(
        () => ({ activeQuestion, toggleQuestion }),
        [ activeQuestion, toggleQuestion ]);

    return (
        <KnowledgeQuestionListContext.Provider value={value}>
            {props.children}
        </KnowledgeQuestionListContext.Provider>
    );
}

/**
 * Props accepted by the `<KnowledgeQuestionItem>` component.
 */
interface KnowledgeQuestionItemProps {
    /**
     * Stable anchor identifier (`contentPath`) for the question, synced with `?q=<id>`.
     */
    id: string;

    /**
     * Question heading displayed in the interactive summary row.
     */
    question: string;
}

/**
 * Expandable Knowledge Base Q&A row rendered inside `<KnowledgeQuestionList>`. Highlights the
 * expanded answer with a subtle tonal tint and a primary-coloured left accent bar, and syncs
 * `?q=<id>` via the enclosing `<KnowledgeQuestionList>`.
 */
export function KnowledgeQuestionItem(
    props: React.PropsWithChildren<KnowledgeQuestionItemProps>)
{
    const { children, id, question } = props;

    const rootRef = useRef<HTMLDivElement>(null);
    const toggledByUserRef = useRef(false);
    const context = useContext(KnowledgeQuestionListContext);

    const expanded = context?.activeQuestion === id;
    const panelId = `kb-panel-${id}`;

    useEffect(() => {
        if (!expanded)
            return;

        if (toggledByUserRef.current) {
            toggledByUserRef.current = false;
            return;
        }

        const frameId = window.requestAnimationFrame(() => {
            rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });

        return () => window.cancelAnimationFrame(frameId);
    }, [ expanded ]);

    function handleToggle() {
        if (!expanded)
            toggledByUserRef.current = true;

        context?.toggleQuestion(id);
    }

    return (
        <QuestionItemRoot expanded={expanded} id={id} ref={rootRef}>
            <QuestionSummaryButton
                aria-controls={panelId}
                aria-expanded={expanded}
                onClick={handleToggle}>
                <QuestionLabel color="textPrimary" expanded={expanded} variant="body2">
                    {question}
                </QuestionLabel>
                <QuestionExpandIcon expanded={expanded} fontSize="small" />
            </QuestionSummaryButton>

            <Collapse in={expanded}>
                <AnswerPanel id={panelId}>
                    <AnswerAccent>
                        {children}
                    </AnswerAccent>
                </AnswerPanel>
            </Collapse>
        </QuestionItemRoot>
    );
}

/**
 * Individual question container transitioning to a subtle secondary-container tint when expanded.
 */
const QuestionItemRoot = styled(Box, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        variants: [
            {
                props: { expanded: true },
                style: {
                    backgroundColor: mixColor(palette.secondary.main, 42, palette.background.paper),
                },
            },
        ],
    };
});

/**
 * Full-width interactive header button toggling a question's answer panel.
 */
const QuestionSummaryButton = styled(ButtonBase)(({ theme }) => ({
    alignItems: 'center',
    display: 'flex',
    gap: theme.spacing(1.5),
    justifyContent: 'space-between',
    padding: theme.spacing(1.5),
    textAlign: 'left',
    transition: theme.transitions.create('background-color', {
        duration: theme.transitions.duration.shorter,
    }),
    width: '100%',

    '&:hover': {
        backgroundColor: (theme.vars || theme).palette.action.hover,
    },
}));

const QuestionLabel = styled(Typography, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>({
    flex: '1 1 auto',
    fontWeight: 500,
    lineHeight: 1.45,
    minWidth: 0,
    variants: [
        {
            props: { expanded: true },
            style: { fontWeight: 600 },
        },
    ],
});

const AnswerPanel = styled(Box)(({ theme }) => ({
    padding: theme.spacing(0.25, 1.5, 1.75),
}));

const AnswerAccent = styled(Box)(({ theme }) => ({
    borderLeft: `2px solid ${(theme.vars || theme).palette.primary.main}`,
    paddingLeft: theme.spacing(1.5),
}));

/**
 * Rotating chevron indicator for expandable Knowledge Base questions.
 */
const QuestionExpandIcon = styled(ExpandMoreIcon, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ theme }) => ({
    color: (theme.vars || theme).palette.text.secondary,
    flexShrink: 0,
    transition: theme.transitions.create('transform', {
        duration: theme.transitions.duration.shorter,
    }),

    variants: [
        {
            props: { expanded: true },
            style: {
                transform: 'rotate(180deg)',
            },
        },
    ],
}));
