// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { OrderScanAction, TicketService } from '@lib/tickets';

/**
 * Threshold in milliseconds above which a difference between `submittedAt` and `createdAt` is
 * surfaced as an offline scanner sync delay rather than normal online clock jitter.
 */
const kOfflineSyncDelayThresholdMs = 60_000;

/**
 * Serialised representation of a single ticket scan action safe to pass to Client Components.
 */
interface SerialisedTicketScanEntry {
    /**
     * Action that took place (`check`, `scan`, or `unscan`).
     */
    action: OrderScanAction['action'];

    /**
     * ISO 8601 timestamp when the scan action was persisted by the ticketing provider.
     */
    createdAt: string;

    /**
     * ISO 8601 timestamp when the scan action was originally submitted on the scanner, populated
     * only when offline sync delayed submission by at least 60 seconds.
     */
    delayedSubmittedAt?: string;
}

/**
 * Serialised scan status and history for a single ticket, safe to pass to Client Components.
 */
export interface SerialisedTicketScanState {
    /**
     * Known scan actions for the ticket, sorted newest-first.
     */
    entries: SerialisedTicketScanEntry[];

    /**
     * Contextual next manual scan direction (`out` when currently scanned in, otherwise `in`).
     */
    nextDirection: 'in' | 'out';

    /**
     * Derived current presence status of the ticket.
     */
    status: 'in' | 'out' | 'unscanned';

    /**
     * ISO 8601 timestamp when the ticket last transitioned to `in` or `out`, when applicable.
     */
    statusChangedAt?: string;
}

/**
 * Encapsulates a ticket’s filtered scan actions and derives its current presence status,
 * contextual next scan direction, and serialised dialog state.
 */
export class TicketScanSnapshot {
    /**
     * Loads scan actions for `purchaseId` from `service`, filters them to `ticketId` (keeping
     * order-level entries without a `ticketId`), and returns a `TicketScanSnapshot`, or
     * `undefined` when scan actions could not be retrieved.
     */
    static async load(
        service: TicketService, purchaseId: number | string, ticketId: number | string,
        options?: { bypassCache?: boolean }): Promise<TicketScanSnapshot | undefined>
    {
        const actions = await service.listOrderScanActions(purchaseId, options);
        if (!actions)
            return undefined;

        const filtered = actions.filter(
            entry => !entry.ticketId || String(entry.ticketId) === String(ticketId));

        return new TicketScanSnapshot(filtered);
    }

    #actions: readonly OrderScanAction[];
    #latestToggle: OrderScanAction | undefined;

    constructor(actions: readonly OrderScanAction[]) {
        this.#actions = actions;
        this.#latestToggle = actions.find(
            entry => entry.action === 'scan' || entry.action === 'unscan');
    }

    /**
     * Current presence status derived from the most recent `scan` or `unscan` entry.
     */
    get status(): 'in' | 'out' | 'unscanned' {
        if (!this.#latestToggle)
            return 'unscanned';

        return this.#latestToggle.action === 'scan' ? 'in' : 'out';
    }

    /**
     * ISO 8601 timestamp of the most recent `scan` or `unscan` transition, when available.
     */
    get statusChangedAt(): string | undefined {
        return this.#latestToggle?.createdAt.toString();
    }

    /**
     * Contextual next manual scan direction based on the ticket’s current status.
     */
    get nextDirection(): 'in' | 'out' {
        return this.status === 'in' ? 'out' : 'in';
    }

    /**
     * Serialises the snapshot for consumption by `<TicketScannerDialog>`.
     */
    toDialogState(): SerialisedTicketScanState {
        const entries: SerialisedTicketScanEntry[] = this.#actions.map(entry => {
            const delayMs = Math.abs(
                entry.createdAt.epochMilliseconds - entry.submittedAt.epochMilliseconds);

            return {
                action: entry.action,
                createdAt: entry.createdAt.toString(),
                delayedSubmittedAt: delayMs >= kOfflineSyncDelayThresholdMs
                    ? entry.submittedAt.toString()
                    : undefined,
            };
        });

        return {
            entries,
            nextDirection: this.nextDirection,
            status: this.status,
            statusChangedAt: this.statusChangedAt,
        };
    }
}
