// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { Dayjs } from 'dayjs';
import { createContext, useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { FormProvider as RHFFormProvider, useForm } from '@proxy/react-hook-form-mui';

import type { ServerAction, ServerActionResult } from '@lib/serverAction';

/**
 * Minimal structural interface matching a `Dayjs` instance with the `utc` plugin enabled, used
 * to serialize date-picker values on submit without eagerly importing `dayjs`.
 */
interface DayjsLike {
    $isDayjsObject: boolean;
    utc(): { toISOString(): string };
}

/**
 * Cached `@lib/DateTime` `dayjs` instance, populated lazily only when `defaultValues` contains a
 * `Temporal.ZonedDateTime` string.
 */
let loadedDayjs: typeof import('@lib/DateTime').dayjs | undefined;

async function loadDayjs() {
    const module = await import('@lib/DateTime');
    loadedDayjs = module.dayjs;
}

/**
 * Regular expression to match a given value as something that may be interpretable by the Temporal
 * `ZonedDateTime` structure. This is not meant to be comprehensive, rather a detection tool after
 * which we'll feed it to `ZonedDateTime` properly to consider the display timezone as well.
 *
 * @source http://dotat.at/tmp/ISO_8601-2004_E.pdf
 */
const kTemporalZonedDateTimeRegexp =
    /^(\d{4}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d:[0-5]\d\.\d+)|(\d{4}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d:[0-5]\d)|(\d{4}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d)/;

/**
 * Returns whether `value` looks like a serialized `Temporal.ZonedDateTime` string.
 */
function isTemporalZonedDateTimeString(value: unknown): value is string {
    return typeof value === 'string' &&
        kTemporalZonedDateTimeRegexp.test(value) &&
        !value.startsWith('[') &&
        value.includes('[');
}

/**
 * Returns whether `value` is a `Dayjs` instance with `.utc()` support.
 */
function isDayjsValue(value: unknown): value is DayjsLike {
    return !!value && typeof value === 'object' && '$isDayjsObject' in value &&
        typeof (value as DayjsLike).utc === 'function';
}

/**
 * Type of the <FormProviderContext> details.
 */
interface TFormProviderContext {
    /**
     * Whether the server action is actively being submitted.
     */
    isPending?: boolean;

    /**
     * Result of the server action, when known.
     */
    result?: ServerActionResult;
}

/**
 * The `FormProviderContext` signals information about the form submission to child components, for
 * example to enable an interactive submission flow to be created.
 */
export const FormProviderContext = createContext<TFormProviderContext>({ /* empty */ });

/**
 * Props accepted by the <FormProvider> component.
 */
export interface FormProviderProps {
    /**
     * The action that should be invoked when the form has been submitted.
     */
    action: ServerAction<any>;

    /**
     * Default values that should be provided to the form. Can be updated while the form is visible,
     * in which case all non-dirty fields will have their values updated.
     */
    defaultValues?: Record<string, any> | undefined | null;

    /**
     * The form that should be used. Will create a new form when omitted.
     */
    form?: ReturnType<typeof useForm>;

    /**
     * Optional callback that can be passed when the dialog should be closed in response to the
     * Server Action.
     */
    onClose?: () => void;

    /**
     * Name of the timezone through which dates and times included in the `defaultValues` should be
     * interpret. Defaults to UTC.
     */
    timezone?: string;
}

/**
 * The <FormProvider> component represents the logic behind a form.
 *
 * This component creates a React Hook Form context for all contained form fields, and automatically
 * includes a submission section that will be shown when any of the contained form fields has been
 * invalidated. On submission, it will post a React Server Action to the given `action`. When the
 * request was successful, the form will be revalidated, and any instructions given by the Server
 * Action -- such as router mutations -- will be imposed.
 *
 * Furthermore, the component manages the default values for the form. These can be mutated when the
 * page refreshes, for example due to data changes elsewhere. In those cases the form fields that
 * have not been touched will be updated with their new values automatically.
 *
 * This component supersedes the <FormContainer> component offered by react-hook-form-mui:
 * https://github.com/dohomi/react-hook-form-mui/blob/master/packages/rhf-mui/src/FormContainer.tsx
 */
export function FormProvider(props: React.PropsWithChildren<FormProviderProps>) {
    const { action, defaultValues, timezone } = props;

    const [ isPending, startTransition ] = useTransition();
    const [ state, setState ] = useState<ServerActionResult | undefined>();
    const [ dayjsReady, setDayjsReady ] = useState<boolean>(() => !!loadedDayjs);

    const hasZonedDateTime = useMemo(
        () => !!defaultValues && Object.values(defaultValues).some(isTemporalZonedDateTimeString),
        [ defaultValues ]);

    useEffect(() => {
        if (!hasZonedDateTime || loadedDayjs)
            return;

        let cancelled = false;
        void loadDayjs().then(() => {
            if (!cancelled)
                setDayjsReady(true);
        });

        return () => { cancelled = true; };
    }, [ hasZonedDateTime ]);

    // Process the `defaultValues` to transform `ZonedDateTime`-compatible date and time notations
    // to DayJS instances, which we still require for the Material UI date components.
    // @see https://github.com/mui/mui-x/issues/4399
    const processedDefaultValues = useMemo(() => {
        if (!defaultValues)
            return undefined;

        if (!hasZonedDateTime)
            return defaultValues;

        let cachedTimezone = timezone;

        const processedDefaultValues: Record<string, Dayjs | boolean | number | string> = {};
        for (const [ key, value ] of Object.entries(defaultValues)) {
            if (isTemporalZonedDateTimeString(value)) {
                if (!dayjsReady || !loadedDayjs)
                    continue;

                try {
                    if (!cachedTimezone)
                        cachedTimezone = Temporal.Now.timeZoneId();

                    const zonedDateTime = Temporal.ZonedDateTime.from(value);
                    const localDateTime = zonedDateTime.withTimeZone(cachedTimezone);

                    processedDefaultValues[key] = loadedDayjs(
                        localDateTime.toString({ timeZoneName: 'never' })).tz(cachedTimezone);

                    continue;

                } catch (error: any) {
                    console.error(`Invalid date/time string ("${value}"), ignoring.`, error);
                }
            }

            processedDefaultValues[key] = value;
        }

        return processedDefaultValues;

    }, [ dayjsReady, defaultValues, hasZonedDateTime, timezone ]);

    const internalForm = useForm({ defaultValues: processedDefaultValues });
    const form = props.form ?? internalForm;
    const router = useRouter();

    // For the values we pass to `reset()`, see the following react-hook-form documentation:
    // https://react-hook-form.com/docs/useform/reset

    useEffect(() => {
        form.reset(processedDefaultValues, {
            // DirtyFields and isDirty will remained, and only none dirty fields will be updated to
            // the latest rest value.
            keepDirtyValues: true,

            // Form input values will be unchanged.
            keepValues: false,
        });
    }, [ processedDefaultValues, form ]);

    const handleSubmit = form.handleSubmit(async (data: unknown) => {
        await startTransition(async () => {
            setState(undefined);

            if (!!data && typeof data === 'object') {
                for (const [ key, value ] of Object.entries(data)) {
                    if (isDayjsValue(value))
                        (data as any)[key] = value.utc().toISOString();
                }
            }

            const result = await action(data);
            if (!!result.success) {
                form.reset({ /* fields */ }, {
                    // DirtyFields and isDirty will remained, and only none dirty fields will be
                    // updated to the latest rest value.
                    keepDirtyValues: true,

                    // Form input values will be unchanged.
                    keepValues: true,
                });

                if (!!result.clear) {
                    for (const field of Object.keys(form.getValues()))
                        form.setValue(field, /* clear= */ '');
                }

                if (!!result.close)
                    props.onClose?.();

                if (!!result.redirect)
                    router.push(result.redirect);

                if (!!result.refresh)
                    router.refresh();
            }

            setState(result);
        });
    });

    const [ context, setContext ] = useState<TFormProviderContext>({ /* empty */ });
    useEffect(() => {
        setContext({
            isPending,
            result: state,
        });
    }, [ isPending, state ]);

    return (
        <RHFFormProvider {...form}>
            <form noValidate onSubmit={handleSubmit}>
                <FormProviderContext.Provider value={context}>
                    {props.children}
                </FormProviderContext.Provider>
            </form>
        </RHFFormProvider>
    );
}
