// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

// -------------------------------------------------------------------------------------------------
// Don't include this file directly, instead use //app/admin/content/ContentEditor.tsx
// -------------------------------------------------------------------------------------------------

import Box from '@mui/material/Box';

import type { DirectiveDescriptor, JsxComponentDescriptor, MDXEditorMethods } from '@mdxeditor/editor';
import { EditorView } from '@codemirror/view';
import {
    AdmonitionDirectiveDescriptor, BlockTypeSelect, BoldItalicUnderlineToggles, CreateLink,
    DiffSourceToggleWrapper, GenericJsxEditor, ListsToggle, MDXEditor, Separator, UndoRedo,
    diffSourcePlugin, headingsPlugin, jsxPlugin, linkPlugin, linkDialogPlugin, listsPlugin,
    markdownShortcutPlugin, quotePlugin, tablePlugin, thematicBreakPlugin, toolbarPlugin,
    directivesPlugin, GenericDirectiveEditor }
        from '@mdxeditor/editor';

import { unrecognisedNodePlugin } from './mdxEditorPlugins';

/**
 * Props accepted by the <ContentEditorMdx> component.
 */
interface ContentEditorMdxProps {
    /**
     * The Markdown that should be displayed within the component.
     */
    markdown?: string;

    /**
     * The ref that should be passed to the underlying <MDXEditor> component.
     */
    innerRef?: React.Ref<MDXEditorMethods>;
}

/**
 * The <ContentEditorMdx> component is our implementation of the MDXEditor component, with all the
 * plugins loaded that we require. It's designed to be embedded within the <ContentEditor>.
 */
export default function ContentEditorMdx({ innerRef, markdown }: ContentEditorMdxProps) {
    const jsxComponentDescriptors: JsxComponentDescriptor[] = [
        {
            name: 'RemoteContent',
            kind: 'text',
            props: [
                { name: 'event', type: 'string' },
                { name: 'type', type: 'string' },
            ],
            hasChildren: false,
            Editor: GenericJsxEditor,
        },
    ];

    const nonce = typeof window !== 'undefined' ? globalThis.__webpack_nonce__ : undefined;

    return (
        <Box sx={{ '& [contenteditable="true"]': { fontFamily: 'Roboto', padding: 0 },
                   '& .cm-content': { whiteSpace: 'normal !important' } }}>
            <MDXEditor contentEditableClassName=""
                       ref={innerRef}
                       markdown={markdown ?? ''}
                       plugins={[
                           diffSourcePlugin({
                               codeMirrorExtensions: nonce
                                   ? [ EditorView.cspNonce.of(nonce) ]
                                   : undefined,
                               diffMarkdown: markdown,
                           }),
                           directivesPlugin({
                               directiveDescriptors: [
                                   AdmonitionDirectiveDescriptor,
                                   ButtonDirectiveDescriptor,
                                   RemoteDirectiveDescriptor,
                               ]
                           }),
                           headingsPlugin(),
                           //imagePlugin(),
                           jsxPlugin({ jsxComponentDescriptors }),
                           linkPlugin(),
                           linkDialogPlugin(),
                           listsPlugin(),
                           markdownShortcutPlugin(),
                           quotePlugin(),
                           tablePlugin(),
                           thematicBreakPlugin(),
                           toolbarPlugin({
                               toolbarContents: () =>
                                   <DiffSourceToggleWrapper>
                                       <UndoRedo />
                                       <Separator />
                                       <BoldItalicUnderlineToggles />
                                       <Separator />
                                       <CreateLink />
                                       <ListsToggle />
                                       <Separator />
                                       <BlockTypeSelect />
                                   </DiffSourceToggleWrapper>
                           }),
                           unrecognisedNodePlugin(),
                       ]} />
        </Box>
    );
}

/**
 * Descriptor for the "button" leaf directive, through which FAQ action links can be authored.
 */
const ButtonDirectiveDescriptor: DirectiveDescriptor = {
    Editor: GenericDirectiveEditor,

    attributes: [ 'type', 'url', 'subtitle' ],
    hasChildren: true,
    name: 'button',
    type: 'leafDirective',

    testNode(node) {
        return node.type === 'leafDirective' && node.name === 'button';
    },
};

/**
 * Descriptor for the "remote" directive, through which remote content can be fetched.
 */
const RemoteDirectiveDescriptor: DirectiveDescriptor = {
    Editor: GenericDirectiveEditor,

    attributes: [ /* none */ ],
    hasChildren: true,
    name: 'remote',

    testNode(node) {
        return node.name === 'remote'
    },
}
