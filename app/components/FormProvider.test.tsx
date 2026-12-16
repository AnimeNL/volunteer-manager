// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

// @vitest-environment jsdom

import '@lib/Temporal';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';

import { useFormContext } from '@proxy/react-hook-form-mui';

import { FormProvider } from './FormProvider';

vi.mock('next/navigation', () => ({
    useRouter: () => ({
        push: vi.fn(),
        refresh: vi.fn(),
    }),
}));

function FieldSpy(props: { name: string; onObserved?: (value: unknown) => void }) {
    const { watch } = useFormContext();
    const value = watch(props.name);

    props.onObserved?.(value);

    return <span data-testid={`field-${props.name}`}>{ String(value ?? '') }</span>;
}

describe('FormProvider', () => {
    it('populates plain defaultValues synchronously and submits them unchanged', async () => {
        const action = vi.fn().mockResolvedValue({ success: true });

        render(
            <FormProvider action={action} defaultValues={{ label: 'AnimeCon' }}>
                <FieldSpy name="label" />
                <button type="submit">Submit</button>
            </FormProvider>,
        );

        expect(screen.getByTestId('field-label').textContent).toBe('AnimeCon');

        await act(async () => {
            fireEvent.submit(screen.getByRole('button', { name: 'Submit' }).closest('form')!);
        });

        expect(action).toHaveBeenCalledWith({ label: 'AnimeCon' });
    });

    it('lazily hydrates Temporal.ZonedDateTime defaults to Dayjs and serializes back to UTC', async () => {
        const observed: unknown[] = [];
        const action = vi.fn().mockResolvedValue({ success: true });

        render(
            <FormProvider
                action={action}
                defaultValues={{ startTime: '2026-06-05T10:00:00+02:00[Europe/Amsterdam]' }}
                timezone="Europe/Amsterdam">
                <FieldSpy name="startTime" onObserved={value => observed.push(value)} />
                <button type="submit">Submit</button>
            </FormProvider>,
        );

        // Raw ZonedDateTime strings must never be exposed to form controls before dayjs loads.
        expect(observed.some(value => typeof value === 'string')).toBe(false);

        await waitFor(() => {
            const latest = observed.at(-1) as { $isDayjsObject?: boolean } | undefined;
            expect(latest?.$isDayjsObject).toBe(true);
        });

        await act(async () => {
            fireEvent.submit(screen.getByRole('button', { name: 'Submit' }).closest('form')!);
        });

        expect(action).toHaveBeenCalledWith({ startTime: '2026-06-05T08:00:00.000Z' });
    });

    it('serializes externally created Dayjs values to UTC ISO strings on submit', async () => {
        const { dayjs } = await import('@lib/DateTime');
        const action = vi.fn().mockResolvedValue({ success: true });

        function SetDayjsButton() {
            const { setValue } = useFormContext();
            return (
                <button
                    onClick={() => setValue('when', dayjs('2026-06-05T12:30:00Z'))}
                    type="button">
                    Set date
                </button>
            );
        }

        render(
            <FormProvider action={action} defaultValues={{}}>
                <SetDayjsButton />
                <button type="submit">Submit</button>
            </FormProvider>,
        );

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Set date' }));
        });

        await act(async () => {
            fireEvent.submit(screen.getByRole('button', { name: 'Submit' }).closest('form')!);
        });

        expect(action).toHaveBeenCalledWith({ when: '2026-06-05T12:30:00.000Z' });
    });
});
