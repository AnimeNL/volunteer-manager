// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import type { DefaultValues, FieldValues, SubmitHandler, UseFormReturn }
    from '@proxy/react-hook-form-mui';
import { FormProvider, useForm } from '@proxy/react-hook-form-mui';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';

import type { ServerAction, ServerActionResult } from '@lib/serverAction';
import { ResponsiveDialog, type ResponsiveDialogProps } from './ResponsiveDialog';

/**
 * Props accepted by the <ResponsiveFormDialog> component.
 */
export type ResponsiveFormDialogProps<T extends FieldValues = FieldValues> =
    Omit<ResponsiveDialogProps, 'Container' | 'ContainerProps' | 'additionalContent'> &
{
    /**
     * Default values that should be set to the form. Invalidations will propagate to the form.
     */
    defaultValues?: DefaultValues<T>;

    /**
     * Colour to render the default button for submitting the form in.
     * @default "primary"
     */
    submitColor?: 'primary' | 'secondary' | 'success' | 'error' | 'info' | 'warning';

    /**
     * Whether the default submit button should be disabled (for example while attachments prepare).
     */
    submitDisabled?: boolean;

    /**
     * Label to render on the default button for submitting the form.
     * @default "Submit"
     */
    submitLabel?: string;
} & (
    {
        /**
         * Server Action to invoke when the form is being submitted. The action's response will be
         * adhered to for server-driven behaviour such as state refreshes and redirects.
         */
        action?: never;

        /**
         * Callback to be invoked when the form is ready to be submitted.
         */
        onSubmit: (data: T) => Promise<ServerActionResult | void> | ServerActionResult | void;

    } |
    {
        /**
         * Server Action to invoke when the form is being submitted. The action's response will be
         * adhered to for server-driven behaviour such as state refreshes and redirects.
         */
        action: ServerAction<T>;

        /**
         * Callback to be invoked when the form is ready to be submitted.
         */
        onSubmit?: never;
    });

/**
 * Component that provides a responsive dialog interface appropriate for the device on which it's
 * being displayed. Wraps the component's contents in a form context.
 *
 * The following basic `<ResponsiveFormDialog>` example would invoke `handleSubmit` with an object
 * akin to `{ movie: "value" }`.
 *
 * @example
 *   <ResponsiveFormDialog open={open}
 *                         onClose={handleClose}
 *                         onSubmit={handleSubmit}
 *                         title="What is your favourite movie?">
 *       <TextFieldElement name="movie" label="Favourite movie" required />
 *   </ResponsiveFormDialog>
 */
export function ResponsiveFormDialog<T extends FieldValues = FieldValues>(
    props: React.PropsWithChildren<ResponsiveFormDialogProps<T>>)
{
    const { action, additionalButtons, defaultValues, onSubmit, submitColor, submitDisabled,
        submitLabel, ...responsiveDialogProps } = props;

    const [ error, setError ] = useState<string | undefined>();
    const [ confirmation, setConfirmation ] = useState<string | undefined>();
    const [ loading, setLoading ] = useState<boolean>(false);

    const submitButtonRef = useRef<HTMLButtonElement>(null);
    const wasOpenRef = useRef(false);

    const formContext = useForm<T>({ defaultValues: defaultValues ?? {} as DefaultValues<T> });
    const formContextReset = formContext.reset;

    const router = useRouter();

    const resetOnOpen = useEffectEvent(() => {
        formContextReset(defaultValues ? { ...defaultValues } : {} as DefaultValues<T>);

        setConfirmation(undefined);
        setError(undefined);
        setLoading(false);
    });

    useEffect(() => {
        if (!props.open) {
            wasOpenRef.current = false;
            return;
        }

        if (!wasOpenRef.current) {
            wasOpenRef.current = true;
            resetOnOpen();
        }

        // Attempt to force focus on the submit button after a slight delay:
        const timer = setTimeout(() => submitButtonRef.current?.focus(), 150);
        return () => clearTimeout(timer);
    }, [ props.open ]);

    // ---------------------------------------------------------------------------------------------

    async function handleSuccess(data: FieldValues) {
        setError(undefined);
        setLoading(true);

        let response;
        try {
            const typedData = data as T;
            if (!!action)
                response = await action(typedData);
            else if (!!onSubmit)
                response = await onSubmit(typedData);
        } catch (error: any) {
            setError(error.message || 'An internal error has occurred');
            setLoading(false);
            return;
        }

        if (!!response) {
            if (!response.success) {
                setError(response.error || 'An internal error has occurred');
                setLoading(false);
                return;
            }

            if (!!response.close)
                props.onClose?.();

            if (!!response.message)
                setConfirmation(response.message);

            if (!!response.redirect)
                router.push(response.redirect);

            if (!!response.refresh)
                router.refresh();
        }

        setLoading(false);
    }

    // ---------------------------------------------------------------------------------------------

    const ContainerProps = {
        formContext: formContext,
        onSuccess: handleSuccess,
    };

    return (
        <ResponsiveDialog closeLabel="Cancel"
                          {...responsiveDialogProps}
                          Container={InterceptingFormContainer}
                          ContainerProps={ContainerProps}
                          additionalContent={
                              <Collapse in={!!confirmation || !!error} sx={{ mt: '0 !important' }}>
                                  { !!confirmation &&
                                      <Alert severity="success" sx={{ marginTop: 2 }}>
                                          {confirmation}
                                      </Alert> }
                                  { !!error &&
                                      <Alert severity="error" sx={{ marginTop: 2 }}>
                                          {error}
                                      </Alert> }
                              </Collapse> }
                          additionalButtons={
                              <>
                                  <Button ref={submitButtonRef} loading={loading}
                                          disabled={!!confirmation || !!submitDisabled}
                                          variant="contained"
                                          color={submitColor || 'primary'} size="small"
                                          type="submit" autoFocus>
                                      { submitLabel || 'Submit' }
                                  </Button>
                                  {props.additionalButtons}
                              </>
                          } />
    );
}

/**
 * Props accepted by the <InterceptingFormContainer> component.
 */
interface InterceptingFormContainerProps {
    formContext: UseFormReturn<any>;
    onSuccess: SubmitHandler<FieldValues>;
}

/**
 * Intercepting container that wraps `<FormProvider>` in a `<div>` that stops propagation of the
 * `submit` event, preventing parent forms from being submitted when this dialog's form is submitted.
 */
function InterceptingFormContainer(props: React.PropsWithChildren<InterceptingFormContainerProps>) {
    return (
        <div onSubmit={event => event.stopPropagation()}>
            <FormProvider {...props.formContext}>
                <form noValidate onSubmit={props.formContext.handleSubmit(props.onSuccess)}>
                    {props.children}
                </form>
            </FormProvider>
        </div>
    );
}
