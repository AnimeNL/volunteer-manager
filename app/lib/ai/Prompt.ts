// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Language } from './Language';
import type { TextGenerationComplexity } from '@lib/integrations/genai/Client';
import { type Settings, readSettings } from '@lib/Settings';
import { type PromptParameters, PromptTemplate } from './PromptTemplate';

/**
 * Type of prompt that a particular Prompt instance represents.
 *
 * * `Communication` prompts must have the default system prompt associated with them,
 * * `Feature` prompts have no restrictions,
 * * `Internal` prompts have no restrictions.
 */
export type PromptType = 'Communication' | 'Feature' | 'Internal';

/**
 * Utility type to extract the |Settings| values that map to type |T| values, and ignore the rest.
 */
type TypedSettings<B, T> = { [k in keyof B]: B[k] extends T ? k : never }[keyof B];

/**
 * Type defining the metadata associated with a particular prompt type.
 */
type Metadata = {
    /**
     * Unique ID through which this prompt can be identified.
     */
    id: string;

    /**
     * Label that describes that this prompt is about.
     */
    label: string;

    /**
     * Description of the prompt, in a slightly more elaborate manner. (2-3 sentences.)
     */
    description: string;

    /**
     * Settings in which certain properties of this prompt will be stored.
     */
    settings: {
        /**
         * When given, the setting in which the complexity of this prompt will be stored.
         */
        complexity?: TypedSettings<Settings, TextGenerationComplexity>;

        /**
         * The setting containing the input text of this prompt, uncompiled.
         */
        prompt: TypedSettings<Settings, string>;

        /**
         * When given, the setting containing an additional system prompt made available to the
         * base system prompt when executing this prompt.
         */
        systemPrompt?: TypedSettings<Settings, string>;
    };
} & (
    {
        /**
         * Type of prompt, which dictates on which internal maintenance page it should appear.
         */
        type: Exclude<PromptType, 'Communication'>;
    } |
    {
        /**
         * Type of prompt, which dictates on which internal maintenance page it should appear.
         */
        type: 'Communication';

        /**
         * What's the communication in regards to? Complete this sentence:
         * @example "Sent John an e-mail regarding [...]"
         */
        regarding: string;
    }
);

/**
 * This is the base class that implements the core functionality of dealing with prompts, i.e.
 * reading configured prompt text, putting it through template compilation and executing it with the
 * right set of parameters expected by the prompt. It's not meant to be instantiated directly.
 */
export abstract class Prompt<T extends PromptParameters> {
    #complexity: TextGenerationComplexity;
    #systemPrompt: string | undefined;
    #templateText: string | undefined;
    #template: PromptTemplate | undefined;

    constructor(templateText?: string) {
        this.#complexity = 'medium';
        this.#systemPrompt = undefined;
        this.#templateText = templateText;
        this.#template = undefined;
    }

    /**
     * Returns the metadata information for this prompt.
     */
    abstract get metadata(): Metadata;

    /**
     * Returns the parameters accepted by this prompt that should be used for example purposes.
     */
    abstract get exampleParameters(): T;

    /**
     * Returns the intended complexity of this prompt. May be configurable.
     */
    get complexity() { return this.#complexity; }

    /**
     * Returns the additional system prompt configured for this prompt, when available.
     */
    get systemPrompt() { return this.#systemPrompt; }

    /**
     * Returns the template for this prompt. Will lazily obtain the prompt's text from settings if
     * this is the first access, which may incur a database operation.
     */
    get template(): Promise<PromptTemplate> {
        return this.loadTemplate();
    }

    /**
     * Loads and compiles the template for this prompt when it has not been initialised yet.
     */
    private async loadTemplate(): Promise<PromptTemplate> {
        if (this.#template === undefined) {
            const { complexity, prompt, systemPrompt } = this.metadata.settings;
            if (this.#templateText === undefined || !!complexity || !!systemPrompt) {
                const keys = [
                    prompt,
                    ...(complexity ? [ complexity ] : []),
                    ...(systemPrompt ? [ systemPrompt ] : []),
                ];
                const settings = await readSettings(keys);

                if (!!complexity)
                    this.#complexity = settings[complexity] ?? 'medium';

                if (!!systemPrompt)
                    this.#systemPrompt = settings[systemPrompt]?.trim() || undefined;

                if (!this.#templateText)
                    this.#templateText = settings[prompt] ?? '';
            }

            this.#template = PromptTemplate.compile(this.#templateText);
        }

        return this.#template;
    }

    /**
     * Returns the message subject that should be used in the given |language| with the |params|.
     * Communication prompts are expected to override this method.
     */
    getSubject(params: T, language: Language): string {
        throw new Error('Prompt::getSubject() has not been implemented for this type');
    }

    /**
     * Evaluates the prompt with the given |params|. The first invocation of this method will result
     * in a setting being read in order to obtain the prompt's text.
     */
    async evaluate(params: T): Promise<string> {
        const template = await this.template;
        return template.evaluate(params);
    }

    /**
     * Computes the valid parameter paths based on the example parameters that are made available to
     * the prompt instance. Will return the result as a set. Used by the validator, as well as by
     * the user interface to identify the available parameters.
     */
    get parameters(): Map<string, string> {
        const paths = new Map<string, string>();

        const seen: WeakSet<object> = new WeakSet([ this.exampleParameters ]);
        const stack: [{ node: object, prefix: string }] = [
            {
                node: this.exampleParameters,
                prefix: '',
            }
        ];

        while (stack.length > 0) {
            const { node, prefix } = stack.pop()!;

            const keys = Object.keys(node).reverse();
            for (const key of keys) {
                const value = node[key as keyof typeof node];
                const path = prefix ? `${prefix}.${key}` : key;

                if (typeof value === 'object' && value && !seen.has(value))
                    stack.push({ node: value, prefix: path });
                else
                    paths.set(path, `${value}`);
            }
        }

        return paths;
    }
}
