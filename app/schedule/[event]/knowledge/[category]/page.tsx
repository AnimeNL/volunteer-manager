// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Box from '@mui/material/Box';

import { ExpandableDetailCard } from '../../components/ExpandableDetailCard';
import { ExpandableScheduleGroup, ExpandableScheduleRow }
    from '../../components/ExpandableScheduleRow';
import { Header } from '../../components/Header';
import { KnowledgeActionList } from '../KnowledgeActionList';
import { KnowledgeBaseIcon } from '@components/KnowledgeBaseIcon';
import { LimitedStatusIcon } from '../../components/ScheduleRowPrimitives';
import { Markdown } from '@components/Markdown';
import { Page } from '../../components/Page';
import { ScheduleList } from '../../components/ScheduleList';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getKnowledgeBaseCategory } from '../knowledgeData';
import { getSchedulePath } from '../../lib/navigationTypes';
import { requireScheduleAccess } from '../../lib/access';

/**
 * Knowledge Base category detail page displaying all alphabetically sorted FAQ questions.
 */
export default async function ScheduleKnowledgeCategoryPage(
    props: PageProps<'/schedule/[event]/knowledge/[category]'>)
{
    const { category: categoryParam, event: eventSlug } = await props.params;
    const context = await requireScheduleAccess(eventSlug);
    const category = await getKnowledgeBaseCategory(context, categoryParam);
    if (!category)
        notFound();

    return (
        <Page
            header={
                <Header
                    actions={
                        category.limited ? <LimitedStatusIcon fontSize="small" mx={0.75} /> : undefined
                    }
                    description={category.description}
                    icon={ <KnowledgeBaseIcon variant={category.icon} /> }
                    parent={{
                        href: getSchedulePath(context.event.slug, '/knowledge'),
                        label: 'Knowledge base',
                    }}
                    title={category.title} />
            }>
            <ExpandableScheduleGroup defaultValue={category.questions[0]?.id} queryParam="q">
                <ScheduleList variant="segmented">
                    { category.questions.map(({ actions, answer, id, question }) =>
                        <ExpandableScheduleRow
                            key={id}
                            highlightOnExpand={false}
                            id={id}
                            queryValue={id}
                            title={
                                <Box component="span" sx={{ whiteSpace: 'normal' }}>
                                    {question}
                                </Box>
                            }>
                            { !!answer &&
                                <ExpandableDetailCard>
                                    <Markdown content={answer} variant="body2" />
                                </ExpandableDetailCard> }
                            { actions.length > 0 &&
                                <Box sx={{ mt: answer ? -0.75 : 0, pb: 1.5, px: 1.5 }}>
                                    <KnowledgeActionList actions={actions} />
                                </Box> }
                        </ExpandableScheduleRow> ) }
                </ScheduleList>
            </ExpandableScheduleGroup>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ category: 'category' }, 'Knowledge base', { event: 'event' });
