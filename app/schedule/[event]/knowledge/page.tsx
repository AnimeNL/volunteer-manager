// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';

import { EmptyStateCard } from '../components/EmptyStateCard';
import { Header } from '../components/Header';
import { KnowledgeCategoryGrid } from './KnowledgeCategoryGrid';
import { Page } from '../components/Page';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getKnowledgeBaseCategories } from './knowledgeData';
import { requireScheduleAccess } from '../lib/access';

/**
 * Knowledge Base index page for the schedule portal.
 */
export default async function ScheduleKnowledgePage(
    props: PageProps<'/schedule/[event]/knowledge'>)
{
    const { event: eventSlug } = await props.params;
    const context = await requireScheduleAccess(eventSlug);
    const categories = await getKnowledgeBaseCategories(context);

    return (
        <Page
            header={
                <Header
                    description="Answers before you ask"
                    icon={ <InfoOutlinedIcon /> }
                    title="Knowledge base" />
            }>
            { !categories.length &&
                <EmptyStateCard
                    description="The knowledge base for this event is not available yet."
                    icon={ <InfoOutlinedIcon fontSize="large" /> }
                    title="Knowledge base unavailable" /> }
            { categories.length > 0 &&
                <KnowledgeCategoryGrid categories={categories} eventSlug={context.event.slug} /> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Knowledge base', { event: 'event' });
