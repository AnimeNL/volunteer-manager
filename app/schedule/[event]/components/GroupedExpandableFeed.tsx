// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { EmptyStateCard } from './EmptyStateCard';
import { ExpandableScheduleGroup } from './ExpandableScheduleRow';
import { ScheduleSection } from './ScheduleSection';

interface ScheduleEntryGroup<T> {
    items: T[];
    key: string;
    label: string;
}

/**
 * Groups an ordered list of entries into buckets keyed by `getGroup(entry).key`, preserving the
 * relative order of both groups and items within each group.
 */
export function groupScheduleEntries<T>(
    items: readonly T[],
    getGroup: (item: T) => { key: string; label: string }): ScheduleEntryGroup<T>[]
{
    const groups: ScheduleEntryGroup<T>[] = [];
    const byKey = new Map<string, ScheduleEntryGroup<T>>();

    for (const item of items) {
        const { key, label } = getGroup(item);
        let group = byKey.get(key);
        if (!group) {
            group = { items: [], key, label };
            byKey.set(key, group);
            groups.push(group);
        }
        group.items.push(item);
    }

    return groups;
}

interface GroupedExpandableFeedProps<T> {
    emptyDescription: React.ReactNode;
    emptyIcon?: React.ReactNode;
    emptyTitle: React.ReactNode;
    groups: readonly ScheduleEntryGroup<T>[];
    queryParam: string;
    renderItem: (item: T) => React.ReactNode;
}

/**
 * Shared grouped feed composing `<EmptyStateCard>`, `<ExpandableScheduleGroup>`, and segmented
 * `<ScheduleSection>` lists. Kept free of `'use client'` for both Server and Client Components.
 */
export function GroupedExpandableFeed<T>(props: GroupedExpandableFeedProps<T>) {
    const { emptyDescription, emptyIcon, emptyTitle, groups, queryParam, renderItem } = props;

    if (!groups.length) {
        return (
            <EmptyStateCard
                description={emptyDescription}
                icon={emptyIcon}
                title={emptyTitle} />
        );
    }

    return (
        <ExpandableScheduleGroup queryParam={queryParam}>
            { groups.map(group => (
                <ScheduleSection key={group.key} title={group.label} variant="segmented">
                    { group.items.map(renderItem) }
                </ScheduleSection>
            )) }
        </ExpandableScheduleGroup>
    );
}
