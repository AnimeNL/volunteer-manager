// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { EmptyStateCard } from './EmptyStateCard';
import { ExpandableScheduleGroup } from './ExpandableScheduleRow';
import { ScheduleSection } from './ScheduleSection';

/**
 * Single titled group of entries rendered as a segmented `<ScheduleSection>`.
 */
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

/**
 * Props accepted by `<GroupedExpandableFeed>`.
 */
interface GroupedExpandableFeedProps<T> {
    /**
     * Description rendered inside `<EmptyStateCard>` when `groups` is empty.
     */
    emptyDescription: React.ReactNode;

    /**
     * Heading rendered inside `<EmptyStateCard>` when `groups` is empty.
     */
    emptyTitle: React.ReactNode;

    /**
     * Pre-grouped sections rendered in order.
     */
    groups: readonly ScheduleEntryGroup<T>[];

    /**
     * Optional callback invoked whenever the active expanded row changes.
     */
    onActiveChange?: (value: string | null) => void;

    /**
     * URL query parameter name backing `<ExpandableScheduleGroup>`.
     */
    queryParam: string;

    /**
     * Renders a single entry row inside its segmented `<ScheduleSection>`.
     */
    renderItem: (item: T) => React.ReactNode;
}

/**
 * Shared grouped feed composing `<EmptyStateCard>`, `<ExpandableScheduleGroup>`, and segmented
 * `<ScheduleSection>` lists. Kept free of `'use client'` so it can render inside both Server
 * Components (e.g. Feedback) and Client Components (e.g. Duty Book).
 */
export function GroupedExpandableFeed<T>(props: GroupedExpandableFeedProps<T>) {
    const {
        emptyDescription,
        emptyTitle,
        groups,
        onActiveChange,
        queryParam,
        renderItem,
    } = props;

    if (!groups.length)
        return <EmptyStateCard description={emptyDescription} title={emptyTitle} />;

    return (
        <ExpandableScheduleGroup onChange={onActiveChange} queryParam={queryParam}>
            { groups.map(group => (
                <ScheduleSection key={group.key} title={group.label} variant="segmented">
                    { group.items.map(renderItem) }
                </ScheduleSection>
            )) }
        </ExpandableScheduleGroup>
    );
}
