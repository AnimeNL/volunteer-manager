// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import Link from '@app/LinkProxy';

import type { Components } from 'rehype-react';

import { default as MuiLink } from '@mui/material/Link';
import Alert, { type AlertProps } from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

import { MarkdownRemoteContent } from './MarkdownRemoteContent';
import { isSafeLinkHref } from './isSafeLinkHref';

/**
 * Component variants to integrate the Markdown renderer with our use of Material UI.
 */
export const kMuiComponents: Partial<Components> = {
    // ---------------------------------------------------------------------------------------------
    // Typography components
    // ---------------------------------------------------------------------------------------------

    h1: ({ children, ...props }) =>
        <Typography variant="g5" component="h1" {...props}>
            {children}
        </Typography>,
    
    h2: ({ children, ...props }) =>
        <Typography variant="h6" component="h2" {...props}>
            {children}
        </Typography>,

    h3: ({ children, ...props }) =>
        <Typography variant="subtitle1" component="h3" {...props}>
            {children}
        </Typography>,

    h4: ({ children, ...props }) =>
        <Typography variant="subtitle2" component="h4" {...props}>
            {children}
        </Typography>,

    a: ({ children, href, ...props }) => {
        if (!isSafeLinkHref(href))
            return <span>{children}</span>;

        return (
            <MuiLink component={Link} href={href} {...props}>
                {children}
            </MuiLink>
        );
    },

    p: ({ children, ...props }) =>
        <Typography variant="inherit" component="p" {...props}>
            {children}
        </Typography>,

    code: ({ children, ...props }) =>
        <Typography variant="inherit" component="code" sx={{
            fontFamily: 'monospace',
            whiteSpace: 'pre-line'
        }} {...props}>
            {children}
        </Typography>,

    pre: ({ children, ...props }) =>
        <Box component="pre" {...props} sx={{
            backgroundColor: 'var(--mui-palette-background-default)',
            borderRadius: '4px',
            padding: '4px 8px',
        }}>
            {children}
        </Box>,

    // ---------------------------------------------------------------------------------------------
    // List-related components
    // ---------------------------------------------------------------------------------------------

    ol: ({ children, ...props }) =>
        <Box component="ol" {...props}>
            {children}
        </Box>,

    ul: ({ children, ...props }) =>
        <Box component="ul" {...props}>
            {children}
        </Box>,

    li: ({ children, ...props }) =>
        <Typography component="li" variant="inherit" {...props}>
            {children}
        </Typography>,

    // ---------------------------------------------------------------------------------------------
    // Admonition (via the plugin)
    // ---------------------------------------------------------------------------------------------

    admonition: ({ children, type, ...props }) => {
        let severity: AlertProps['severity'];
        switch (type) {
            case 'caution':
                severity = 'warning';
                break;

            case 'danger':
                severity = 'error';
                break;

            case 'tip':
                severity = 'success';
                break;

            case 'info':
            case 'note':
            default:
                severity = 'info';
                break;
        }

        return (
            <Alert severity={severity} variant="outlined" {...props}>
                {children}
            </Alert>
        );
    },

    remote: ({ children, type, ...props }) => {
        if (typeof children !== 'string' || !children.length) {
            return (
                <Alert severity="error" variant="outlined">
                    Unable to inject remote content, identifier must be plain text.
                </Alert>
            );
        }

        return <MarkdownRemoteContent id={children} />;
    },

    action: ({ children, href, url }) => {
        const target = typeof url === 'string' ? url : typeof href === 'string' ? href : undefined;
        const trimmed = target?.trim();
        if (!trimmed || !isSafeLinkHref(trimmed))
            return null;

        const isExternal = /^https?:\/\//i.test(trimmed);
        return (
            <Typography variant="inherit" component="p">
                <MuiLink
                    component={Link}
                    href={trimmed}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    target={isExternal ? '_blank' : undefined}>
                    {children}
                </MuiLink>
            </Typography>
        );
    },
};
