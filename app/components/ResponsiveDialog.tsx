// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import React from 'react';

import type { DialogProps } from '@mui/material/Dialog';
import type { Theme } from '@mui/material/styles';
import Button, { type ButtonProps } from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Drawer, { drawerClasses } from '@mui/material/Drawer';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { styled } from '@mui/material/styles';

/**
 * Props accepted by the <ResponsiveDialog> component.
 */
export interface ResponsiveDialogProps<T extends React.JSXElementConstructor<any> = any> {
    /**
     * Container to display the dialog's contents in, if any.
     */
    Container?: T;

    /**
     * Props to pass to the wrapping container.
     */
    ContainerProps?: React.ComponentProps<T>;

    /**
     * Additional buttons to display on the dialog, if any.
     */
    additionalButtons?: React.ReactNode;

    /**
     * Additional content to display in the dialog, if any.
     */
    additionalContent?: React.ReactNode;

    /**
     * Label to render on the default button for closing the dialog.
     * @default "Close"
     */
    closeLabel?: string;

    /**
     * Variant for the close button. Defaults to `'text'` on mobile.
     */
    closeVariant?: ButtonProps['variant'];

    /**
     * Optional description text to display.
     */
    description?: React.ReactNode;

    /**
     * Optional maximum width of the desktop dialog.
     */
    maxWidth?: DialogProps['maxWidth'];

    /**
     * Optional leading icon element rendered beside `title`.
     */
    icon?: React.ReactNode;

    /**
     * Callback when the dialog/drawer is closed or cancelled.
     */
    onClose?: () => void;

    /**
     * Whether the dialog/drawer should be open.
     */
    open: boolean;

    /**
     * Title of the action/dialog.
     */
    title?: React.ReactNode;
}

/**
 * Styled drawer. Adjusted styling to behave like a Material UI bottom sheet.
 */
const StyledDrawer = styled(Drawer)(({ theme }) => {
    const cornerRadius = Number(theme.shape.borderRadius) >= 12 ? 24 : 16;

    return {
        [`& .${drawerClasses.paper}`]: {
            borderTopLeftRadius: cornerRadius,
            borderTopRightRadius: cornerRadius,
            paddingLeft: theme.spacing(2),
            paddingRight: theme.spacing(2),
            paddingBottom: 'calc(32px + env(safe-area-inset-bottom, 0px))',
            paddingTop: theme.spacing(1.25),
            maxHeight: '90vh',
        },
    };
});

/**
 * Compact bottom-sheet drag handle indicator rendered at the top of mobile drawers.
 */
const SheetHandle = styled('div')(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.divider,
    borderRadius: 9999,
    height: 4,
    margin: theme.spacing(0, 'auto', 1),
    width: 36,
}));

/**
 * Styled title, with amended spacing around it.
 */
const DrawerTitle = styled(Typography)(({ theme }) => ({
    margin: theme.spacing(1, 0),
    fontWeight: 600,
}));

/**
 * Component for the action dialog (desktop).
 */
function ResponsiveDialogDesktop(props: React.PropsWithChildren<ResponsiveDialogProps>) {
    const Container = props.Container || React.Fragment;
    return (
        <Dialog open={props.open} onClose={props.onClose} fullWidth maxWidth={props.maxWidth}>
            <Container {...props.ContainerProps}>
                <DialogTitle sx={{ pb: 1 }}>
                    { !!props.icon &&
                        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                            {props.icon}
                            <span>{props.title}</span>
                        </Stack> }
                    { !props.icon && props.title }
                </DialogTitle>
                <DialogContent>
                    <Stack direction="column" spacing={2}>
                        { !!props.description &&
                            <Typography color="textSecondary" component="div" variant="body2">
                                {props.description}
                            </Typography> }
                        {props.children}
                        {props.additionalContent}
                    </Stack>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5, pt: 0 }}>
                    <Stack direction="row-reverse" spacing={1.5}>
                        {props.additionalButtons}
                        <Button onClick={props.onClose} size="small" variant={props.closeVariant}>
                            { props.closeLabel || 'Close' }
                        </Button>
                    </Stack>
                </DialogActions>
            </Container>
        </Dialog>
    );
}

/**
 * Component for the action drawer (mobile).
 */
function ResponsiveDialogMobile(props: React.PropsWithChildren<ResponsiveDialogProps>) {
    const Container = props.Container || React.Fragment;
    return (
        <StyledDrawer anchor="bottom" open={props.open} onClose={props.onClose}>
            <Container {...props.ContainerProps}>
                <SheetHandle aria-hidden="true" />
                { !props.title && <DrawerTitle /> }
                { !!props.title &&
                    <DrawerTitle variant="h6">
                        { !!props.icon &&
                            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                                {props.icon}
                                <span>{props.title}</span>
                            </Stack> }
                        { !props.icon && props.title }
                    </DrawerTitle> }
                <Stack direction="column" spacing={2}>
                    { props.description &&
                        <Typography color="textSecondary" component="div" variant="body2">
                            {props.description}
                        </Typography> }
                    {props.children}
                    {props.additionalContent}
                </Stack>
                <Stack direction="column" spacing={1} sx={{ mt: 2 }}>
                    {props.additionalButtons}
                    <Button
                        onClick={props.onClose}
                        size="small"
                        variant={props.closeVariant ?? 'text'}>
                        { props.closeLabel || 'Close' }
                    </Button>
                </Stack>
            </Container>
        </StyledDrawer>
    );
}

/**
 * The <ResponsiveDialog> base component provides a responsive dialog (desktop) or drawer (mobile)
 * for common actions, handling titles, description text, custom children, and uniform action
 * buttons.
 */
export function ResponsiveDialog(props: React.PropsWithChildren<ResponsiveDialogProps>) {
    const isMobile = useMediaQuery((theme: Theme) => theme.breakpoints.down('md'));
    return isMobile
        ? <ResponsiveDialogMobile {...props} />
        : <ResponsiveDialogDesktop {...props} />;
}
