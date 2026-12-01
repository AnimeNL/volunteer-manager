// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import LockOutlinedIcon from '@mui/icons-material/LockOutlined';

import { Header } from '../../components/Header';
import { KnowledgeBaseIcon } from '@components/KnowledgeBaseIcon';
import { KnowledgeQuestionItem, KnowledgeQuestionList } from './KnowledgeQuestionList';
import { Markdown } from '@components/Markdown';
import { Page } from '../../components/Page';
import { RestrictedBadge } from '../../components/RestrictedBadge';
import { ScheduleSection } from '../../components/ScheduleSection';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getKnowledgeBaseCategory } from '../../lib/data/knowledgeData';
import { pluralize } from '../../lib/format';
import { requireScheduleAccess } from '../../lib/getScheduleAccess';

/**
 * Knowledge Base category detail page displaying all alphabetically sorted FAQ questions.
 */
export default async function ScheduleKnowledgeCategoryPage(
    props: PageProps<'/schedule2/[event]/knowledge/[category]'>)
{
    const { category: categoryParam, event: eventSlug } = await props.params;
    const context = await requireScheduleAccess(eventSlug);
    const category = await getKnowledgeBaseCategory(context, categoryParam);
    if (!category)
        notFound();

    const countLabel = pluralize(category.questions.length, 'question');

    return (
        <Page
            header={
                <Header
                    actions={
                        category.limited ? (
                            <RestrictedBadge
                                icon={ <LockOutlinedIcon fontSize="small" /> }
                                mx={0.75}
                                title="Access is limited" />
                        ) : undefined
                    }
                    description={category.description}
                    icon={ <KnowledgeBaseIcon variant={category.icon} /> }
                    title={category.title} />
            }>
            <KnowledgeQuestionList>
                <ScheduleSection title={countLabel}>
                    { category.questions.map(({ answer, id, question }) =>
                        <KnowledgeQuestionItem
                            key={id}
                            id={id}
                            question={question}>
                            <Markdown content={answer} variant="body2" />
                        </KnowledgeQuestionItem> ) }
                </ScheduleSection>
            </KnowledgeQuestionList>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ category: 'category' }, 'Knowledge base', { event: 'event' });
