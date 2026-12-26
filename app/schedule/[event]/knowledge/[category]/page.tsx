// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';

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
                    title={category.title} />
            }>
            <ExpandableScheduleGroup defaultValue={category.questions[0]?.id} queryParam="q">
                <ScheduleList variant="segmented">
                    { category.questions.map(({ actions, answer, id, question }) =>
                        <ExpandableScheduleRow
                            key={id}
                            id={id}
                            queryValue={id}
                            title={
                                <Box component="span" sx={{ whiteSpace: 'normal' }}>
                                    {question}
                                </Box>
                            }>
                            <Stack spacing={1.5} sx={{ px: 1.5, pb: 1.75, pt: 0.25 }}>
                                { !!answer &&
                                    <Box sx={{
                                        borderLeft: '2px solid',
                                        borderColor: 'primary.main',
                                        pl: 1.5,
                                    }}>
                                        <Markdown content={answer} variant="body2" />
                                    </Box> }
                                { actions.length > 0 && <KnowledgeActionList actions={actions} /> }
                            </Stack>
                        </ExpandableScheduleRow> ) }
                </ScheduleList>
            </ExpandableScheduleGroup>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ category: 'category' }, 'Knowledge base', { event: 'event' });
