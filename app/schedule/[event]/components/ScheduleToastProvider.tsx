// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { createContext, useContext, useState, useSyncExternalStore } from 'react';

import Button from '@mui/material/Button';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import { styled } from '@mui/material/styles';

import { omitProps } from '../lib/scheduleStyles';

type ScheduleToastTone = 'default' | 'error' | 'success';

interface ScheduleToastAction {
    label: string;
    onClick: () => void;
}

/** Options accepted by `showToast()`. */
interface ScheduleToastOptions {
    action?: ScheduleToastAction;
    durationMs?: number;

    /**
     * Optional coalescing key. Repeated calls with the same key replace a matching queued or
     * active toast instead of stacking duplicates.
     */
    key?: string;
    message: string;
    tone?: ScheduleToastTone;
}

interface ToastEntry {
    action?: ScheduleToastAction;
    durationMs: number;
    id: number;
    key?: string;
    message: string;
    tone: ScheduleToastTone;
}

interface ToastSnapshot {
    active?: ToastEntry;
    open: boolean;
}

class ScheduleToastStore {
    #listeners = new Set<() => void>();
    #nextId = 1;
    #queue: ToastEntry[] = [];
    #snapshot: ToastSnapshot = { open: false };

    subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener);
        return () => { this.#listeners.delete(listener); };
    };

    getSnapshot = (): ToastSnapshot => this.#snapshot;

    show = (options: ScheduleToastOptions) => {
        const entry: ToastEntry = {
            action: options.action,
            durationMs: options.durationMs ?? (options.action ? 6000 : 4000),
            id: this.#nextId++,
            key: options.key,
            message: options.message,
            tone: options.tone ?? 'default',
        };

        if (!this.#snapshot.active) {
            this.#updateSnapshot({ active: entry, open: true });
            return;
        }

        if (entry.key !== undefined) {
            const queuedIndex = this.#queue.findIndex(item => item.key === entry.key);
            if (queuedIndex !== -1) {
                this.#queue[queuedIndex] = entry;
                return;
            }

            if (this.#snapshot.active.key === entry.key) {
                if (this.#queue[0]?.key === entry.key)
                    this.#queue[0] = entry;
                else
                    this.#queue.unshift(entry);
                if (this.#snapshot.open)
                    this.#updateSnapshot({ open: false });
                return;
            }
        }

        this.#queue.push(entry);
    };

    dismiss = (key?: string) => {
        if (key === undefined) {
            if (this.#snapshot.active && this.#snapshot.open)
                this.#updateSnapshot({ open: false });
            return;
        }

        this.#queue = this.#queue.filter(item => item.key !== key);
        if (this.#snapshot.active?.key === key && this.#snapshot.open)
            this.#updateSnapshot({ open: false });
    };

    handleExited = () => {
        const next = this.#queue.shift();
        this.#updateSnapshot(
            next ? { active: next, open: true } : { active: undefined, open: false });
    };

    #updateSnapshot(patch: Partial<ToastSnapshot>) {
        this.#snapshot = { ...this.#snapshot, ...patch };
        for (const listener of this.#listeners)
            listener();
    }
}

interface ScheduleToastContextValue {
    dismissToast: (key?: string) => void;
    showToast: (options: ScheduleToastOptions) => void;
}

const ScheduleToastContext = createContext<ScheduleToastContextValue | undefined>(undefined);

/**
 * Provides a single shared, FIFO-queued toast snackbar for the schedule portal with key-based
 * coalescing and optional tone icons.
 */
export function ScheduleToastProvider(props: React.PropsWithChildren) {
    const [ store ] = useState(() => new ScheduleToastStore());
    const [ api ] = useState<ScheduleToastContextValue>(() => ({
        dismissToast: store.dismiss,
        showToast: store.show,
    }));

    return (
        <ScheduleToastContext value={api}>
            {props.children}
            <ScheduleToastViewport store={store} />
        </ScheduleToastContext>
    );
}

/** Returns the schedule portal’s toast controller (`showToast`, `dismissToast`). */
export function useScheduleToast(): ScheduleToastContextValue {
    const context = useContext(ScheduleToastContext);
    if (!context)
        throw new Error('useScheduleToast must be used within a ScheduleToastProvider.');
    return context;
}

function ScheduleToastViewport(props: { store: ScheduleToastStore }) {
    const { store } = props;
    const { active, open } = useSyncExternalStore(
        store.subscribe, store.getSnapshot, store.getSnapshot);

    const handleClose = (_event: React.SyntheticEvent | Event, reason: string) => {
        if (reason !== 'clickaway')
            store.dismiss();
    };

    const activeTone = active?.tone === 'success' || active?.tone === 'error'
        ? active.tone
        : undefined;
    const message = active && activeTone ? (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <ToneIcon tone={activeTone}>
                { activeTone === 'success' && <CheckCircleOutlinedIcon fontSize="small" /> }
                { activeTone === 'error' && <ErrorOutlineOutlinedIcon fontSize="small" /> }
            </ToneIcon>
            <span>{active.message}</span>
        </Stack>
    ) : active?.message;

    return (
        <Snackbar
            key={active?.id}
            action={active?.action ? (
                <Button color="inherit" size="small"
                        onClick={() => { active.action?.onClick(); store.dismiss(); }}>
                    {active.action.label}
                </Button>
            ) : undefined}
            autoHideDuration={active?.durationMs ?? 4000}
            message={message}
            onClose={handleClose}
            open={open}
            slotProps={{ transition: { onExited: store.handleExited } }} />
    );
}

const ToneIcon = styled('span', {
    shouldForwardProp: omitProps('tone'),
})<{ tone: 'error' | 'success' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        display: 'inline-flex',
        flexShrink: 0,
        variants: ([ 'success', 'error' ] as const).map(tone => ({
            props: { tone },
            style: {
                color: palette[tone].light,
                ...theme.applyStyles('dark', { color: palette[tone].dark }),
            },
        })),
    };
});
