// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Box from '@mui/material/Box';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';

import { ExpandableScheduleGroup, ExpandableScheduleRow }
    from '../../components/ExpandableScheduleRow';
import { Header } from '../../components/Header';
import { KnowledgeBaseIcon } from '@components/KnowledgeBaseIcon';
import { Markdown } from '@components/Markdown';
import { Page } from '../../components/Page';
import { ScheduleSection } from '../../components/ScheduleSection';
import { StatusIcon } from '../../components/ScheduleRowPrimitives';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getKnowledgeBaseCategory } from '../knowledgeData';
import { pluralize } from '../../lib/format';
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

    const countLabel = pluralize(category.questions.length, 'question');

    return (
        <Page
            header={
                <Header
                    actions={
                        category.limited ? (
                            <StatusIcon
                                icon={ <LockOutlinedIcon fontSize="small" /> }
                                mx={0.75}
                                title="Access is limited"
                                tone="warning" />
                        ) : undefined
                    }
                    description={category.description}
                    icon={ <KnowledgeBaseIcon variant={category.icon} /> }
                    title={category.title} />
            }>
            <ExpandableScheduleGroup queryParam="q">
                <ScheduleSection title={countLabel}>
                    { category.questions.map(({ answer, id, question }) =>
                        <ExpandableScheduleRow
                            key={id}
                            id={id}
                            queryValue={id}
                            title={
                                <Box component="span" sx={{ whiteSpace: 'normal' }}>
                                    {question}
                                </Box>
                            }>
                            <Box sx={{ px: 1.5, pb: 1.75, pt: 0.25 }}>
                                <Box sx={{
                                    borderLeft: '2px solid',
                                    borderColor: 'primary.main',
                                    pl: 1.5,
                                }}>
                                    <Markdown content={answer} variant="body2" />
                                </Box>
                            </Box>
                        </ExpandableScheduleRow> ) }
                </ScheduleSection>
            </ExpandableScheduleGroup>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ category: 'category' }, 'Knowledge base', { event: 'event' });
