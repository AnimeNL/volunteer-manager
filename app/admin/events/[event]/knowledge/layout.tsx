// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import CategoryIcon from '@mui/icons-material/Category';
import QuizOutlinedIcon from '@mui/icons-material/QuizOutlined';

import { SectionTabContext } from '@app/admin/components/SectionTabContext';
import { requireAuthenticationWithEvent } from '@lib/auth';

/**
 * Configures the tabs to navigate between questions and categories.
 */
export default async function KnowledgeLayout(
    props: LayoutProps<'/admin/events/[event]/knowledge'>)
{
    const { access, event } = await requireAuthenticationWithEvent(props, 'event.knowledge');
    if (!event.flags.enableKnowledgeBase)
        notFound();

    return (
        <SectionTabContext access={access} tabs={[
            {
                Icon: QuizOutlinedIcon,
                label: 'Questions',
                url: `/admin/events/${event.slug}/knowledge`,
                urlMatchMode: 'strict',
            },
            {
                Icon: CategoryIcon,
                label: 'Categories',
                url: `/admin/events/${event.slug}/knowledge/categories`,
                urlMatchMode: 'strict',
            },
        ]}>
            {props.children}
        </SectionTabContext>
    );
}
