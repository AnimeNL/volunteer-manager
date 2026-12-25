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

/**
 * Optional visual tone for a toast notification rendered by `<ScheduleToastProvider>`.
 */
type ScheduleToastTone = 'default' | 'error' | 'success';

/**
 * Action button rendered alongside a toast message (such as an Undo trigger).
 */
interface ScheduleToastAction {
    label: string;
    onClick: () => void;
}

/**
 * Options accepted by `showToast()`.
 */
interface ScheduleToastOptions {
    /**
     * Optional inline action button. Clicking the action runs `onClick` and dismisses the toast.
     */
    action?: ScheduleToastAction;

    /**
     * Auto-hide duration in milliseconds. Defaults to `6000` when `action` is set, or `4000`.
     */
    durationMs?: number;

    /**
     * Optional coalescing key. Repeated calls with the same key replace a matching queued or
     * active toast instead of stacking duplicates.
     */
    key?: string;

    /**
     * Message text displayed inside the snackbar.
     */
    message: string;

    /**
     * Optional semantic icon tone rendered before the message text.
     */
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
    bottomOffsetPx: number;
    open: boolean;
}

/**
 * External store managing the schedule portal's FIFO toast queue, key coalescing, and ref-counted
 * bottom offsets so updates only re-render the leaf `<ScheduleToastViewport>`.
 */
class ScheduleToastStore {
    #listeners = new Set<() => void>();
    #nextId = 1;
    #offsets = new Map<symbol, number>();
    #queue: ToastEntry[] = [];
    #snapshot: ToastSnapshot = { bottomOffsetPx: 0, open: false };

    subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener);
        return () => {
            this.#listeners.delete(listener);
        };
    };

    getSnapshot = (): ToastSnapshot => this.#snapshot;

    show(options: ScheduleToastOptions) {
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
    }

    dismiss(key?: string) {
        if (key === undefined) {
            if (this.#snapshot.active && this.#snapshot.open)
                this.#updateSnapshot({ open: false });
            return;
        }

        this.#queue = this.#queue.filter(item => item.key !== key);
        if (this.#snapshot.active?.key === key && this.#snapshot.open)
            this.#updateSnapshot({ open: false });
    }

    handleExited() {
        const next = this.#queue.shift();
        if (next)
            this.#updateSnapshot({ active: next, open: true });
        else
            this.#updateSnapshot({ active: undefined, open: false });
    }

    registerOffset(offsetPx: number): () => void {
        const token = Symbol();
        const clamped = Math.max(0, offsetPx);
        this.#offsets.set(token, clamped);
        this.#syncBottomOffset();

        let active = true;
        return () => {
            if (!active)
                return;
            active = false;
            this.#offsets.delete(token);
            this.#syncBottomOffset();
        };
    }

    #syncBottomOffset() {
        let maxOffset = 0;
        for (const value of this.#offsets.values()) {
            if (value > maxOffset)
                maxOffset = value;
        }

        if (maxOffset !== this.#snapshot.bottomOffsetPx)
            this.#updateSnapshot({ bottomOffsetPx: maxOffset });
    }

    #updateSnapshot(patch: Partial<ToastSnapshot>) {
        this.#snapshot = { ...this.#snapshot, ...patch };
        for (const listener of this.#listeners)
            listener();
    }
}

/**
 * Context value exposed by `useScheduleToast()`.
 */
interface ScheduleToastContextValue {
    /**
     * Dismisses the active toast, or removes queued/active toasts matching `key`.
     */
    dismissToast: (key?: string) => void;

    /**
     * Registers an extra bottom clearance in pixels (e.g. for floating action bars) and returns an
     * idempotent cleanup callback.
     */
    registerOffset: (offsetPx: number) => () => void;

    /**
     * Enqueues a toast notification in FIFO order with optional key coalescing.
     */
    showToast: (options: ScheduleToastOptions) => void;
}

const ScheduleToastContext = createContext<ScheduleToastContextValue | undefined>(undefined);

/**
 * Provides a single shared, FIFO-queued toast snackbar for the schedule portal with key-based
 * coalescing, optional tone icons, and a ref-counted bottom offset system.
 */
export function ScheduleToastProvider(props: React.PropsWithChildren) {
    const [ store ] = useState(() => new ScheduleToastStore());
    const [ api ] = useState<ScheduleToastContextValue>(() => ({
        dismissToast: (key?: string) => store.dismiss(key),
        registerOffset: (offsetPx: number) => store.registerOffset(offsetPx),
        showToast: (options: ScheduleToastOptions) => store.show(options),
    }));

    return (
        <ScheduleToastContext value={api}>
            {props.children}
            <ScheduleToastViewport store={store} />
        </ScheduleToastContext>
    );
}

/**
 * Returns the schedule portal's toast controller (`showToast`, `dismissToast`, `registerOffset`).
 */
export function useScheduleToast(): ScheduleToastContextValue {
    const context = useContext(ScheduleToastContext);
    if (!context)
        throw new Error('useScheduleToast must be used within a ScheduleToastProvider.');

    return context;
}

/**
 * Leaf viewport subscribed to the external toast store so queue changes never re-render the App
 * Shell subtree.
 */
function ScheduleToastViewport(props: { store: ScheduleToastStore }) {
    const { store } = props;
    const { active, bottomOffsetPx, open } = useSyncExternalStore(
        store.subscribe, store.getSnapshot, store.getSnapshot);

    const handleClose = (_event: React.SyntheticEvent | Event, reason: string) => {
        if (reason !== 'clickaway')
            store.dismiss();
    };

    const handleAction = () => {
        active?.action?.onClick();
        store.dismiss();
    };

    const activeTone = active?.tone === 'success' || active?.tone === 'error'
        ? active.tone
        : undefined;
    const message = active && activeTone
        ? (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <ToneIcon tone={activeTone}>
                    { activeTone === 'success' && <CheckCircleOutlinedIcon fontSize="small" /> }
                    { activeTone === 'error' && <ErrorOutlineOutlinedIcon fontSize="small" /> }
                </ToneIcon>
                <span>{active.message}</span>
            </Stack>
        )
        : active?.message;

    return (
        <Snackbar
            key={active?.id}
            action={
                active?.action
                    ? (
                        <Button color="inherit" onClick={handleAction} size="small">
                            {active.action.label}
                        </Button>
                    )
                    : undefined
            }
            autoHideDuration={active?.durationMs ?? 4000}
            message={message}
            onClose={handleClose}
            open={open}
            slotProps={{
                root: {
                    style: {
                        '--schedule-toast-offset': `${bottomOffsetPx}px`,
                    } as React.CSSProperties,
                },
                transition: {
                    onExited: () => store.handleExited(),
                },
            }} />
    );
}

/**
 * Semantic icon wrapper tuned for MUI's inverted `SnackbarContent` background in both light and
 * dark colour schemes.
 */
const ToneIcon = styled('span', {
    shouldForwardProp: prop => prop !== 'tone',
})<{ tone: 'error' | 'success' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        display: 'inline-flex',
        flexShrink: 0,
        variants: [
            {
                props: { tone: 'success' },
                style: {
                    color: palette.success.light,
                    ...theme.applyStyles('dark', {
                        color: palette.success.dark,
                    }),
                },
            },
            {
                props: { tone: 'error' },
                style: {
                    color: palette.error.light,
                    ...theme.applyStyles('dark', {
                        color: palette.error.dark,
                    }),
                },
            },
        ],
    };
});
