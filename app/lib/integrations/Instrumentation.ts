// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AsyncLocalStorage } from 'node:async_hooks';

import type { IntegrationLogStatus, IntegrationLogTarget } from '@lib/database/Types';
import { isMockConnection } from '@lib/database/Connection';
import db, { tIntegrationsLogs, truncateToByteLength } from '@lib/database';

/**
 * Default timeout, in milliseconds, applied to `instrumentedFetch()` calls when no explicit
 * `timeoutMs` option is provided.
 */
const kDefaultFetchTimeoutMs = /* 30 seconds= */ 30_000;

/**
 * Async-local storage tracking the active database `taskId` during scheduled task execution.
 */
const kTaskContextStorage = new AsyncLocalStorage<number>();

/**
 * Async-local storage tracking the active `userId` on whose behalf API calls are being made.
 */
const kUserContextStorage = new AsyncLocalStorage<number>();

/**
 * Runs the given `callback` with `taskId` bound in async-local storage so that any instrumented
 * external API calls made during the task are automatically attributed to `taskId`.
 */
export function runWithTaskContext<T>(taskId: number, callback: () => Promise<T>): Promise<T> {
    return kTaskContextStorage.run(taskId, callback);
}

/**
 * Runs the given `callback` with `userId` bound in async-local storage so that any instrumented
 * external API calls made during the callback are automatically attributed to `userId`.
 */
export function runWithUserContext<T>(
    userId: number | undefined, callback: () => Promise<T>): Promise<T>
{
    return userId !== undefined ? kUserContextStorage.run(userId, callback)
                                : callback();
}

/**
 * Context that should be available when creating an Instrumentation
 */
interface InstrumentationContext {
    /**
     * Integration that is being instrumented.
     */
    integration: IntegrationLogTarget;

    /**
     * Operation, as part of the integration, that is being instrumented.
     */
    operation: string;

    /**
     * Active task based on which the call is being made.
     */
    taskId?: number;

    /**
     * User on whose behalf the call is being made.
     */
    userId?: number;
}

/**
 * Status of an instrumented call, which will be updated at runtime for a given `Instrumentation`.
 */
interface InstrumentationStatus {
    /**
     * Status of the instrumented execution. Defaults to "Exception".
     */
    status: IntegrationLogStatus;

    /**
     * Input given to the call. May include both HTTP Headers and body context.
     */
    input?: string;

    /**
     * Output received by the call.
     */
    output?: string;

    /**
     * Duration of the call, from instigation to receiving the first byte of the response.
     */
    durationTimeToFirstByteMs?: number;

    /**
     * Duration of the call, from instigation to having received the full response.
     */
    durationMs?: number;

    /**
     * Exception thrown during the call, if any.
     */
    exception?: Error;
}

/**
 * Runtime callbacks passed to `instrumentedCall()` executions.
 */
interface InstrumentedCallContext {
    /**
     * Marks that the first byte (or initial response frame) of a streaming call has arrived.
     */
    markFirstByte: () => void;
}

/**
 * Options that may be passed to `instrumentedCall()` to customize how the call is recorded.
 */
interface InstrumentedCallOptions<T> {
    /**
     * Input given to the call, serialized as JSON when provided.
     */
    input?: unknown;

    /**
     * Derives the output payload to record from the resolved result of the call.
     */
    output?: (result: T) => unknown;

    /**
     * Determines the outcome status from the resolved result. Defaults to `"Success"`.
     */
    status?: (result: T) => IntegrationLogStatus;
}

/**
 * Options that may be passed to `instrumentedFetch()` to customize how the call is recorded.
 */
interface InstrumentedFetchOptions {
    /**
     * Whether the response body should be omitted from the recorded output.
     */
    omitResponseBody?: boolean;

    /**
     * Maximum duration, in milliseconds, to wait before aborting the request. Defaults to 30
     * seconds.
     */
    timeoutMs?: number;
}

/**
 * Class responsible for instrumenting API calls made as part of our external integrations.
 */
export class Instrumentation {
    /**
     * Creates a new Instrumentation instance for the given `context`. The task ID and user ID will
     * be injected automatically when they can be derived from the execution context.
     */
    public static withContext(context: Omit<InstrumentationContext, 'taskId'>): Instrumentation {
        return new Instrumentation({
            ...context,
            operation: context.operation.substring(0, 255),
            taskId: kTaskContextStorage.getStore(),
            userId: context.userId ?? kUserContextStorage.getStore(),
        });
    }

    // ---------------------------------------------------------------------------------------------

    #context: InstrumentationContext;
    #status: InstrumentationStatus;

    #completionPromise: Promise<void> | undefined;

    private constructor(context: InstrumentationContext) {
        this.#context = context;
        this.#status = {
            status: 'Exception',
        };
    }

    /**
     * Context and status of the instrumented call, only exposed for testing purposes.
     */
    get contextForTesting(): Readonly<InstrumentationContext> { return this.#context; }
    get statusForTesting(): Readonly<InstrumentationStatus> { return this.#status; }

    /**
     * Promise that will be resolved when the instrumentation run has fully completed.
     */
    get completionPromise() { return this.#completionPromise; }

    /**
     * Executes an instrumented asynchronous `callback` for non-HTTP integrations (such as IMAP).
     * Records timing, input/output payloads, and any thrown exceptions in `integrations_logs`.
     */
    async instrumentedCall<T>(
        callback: (context: InstrumentedCallContext) => Promise<T>,
        options?: InstrumentedCallOptions<T>): Promise<T>
    {
        if (!!this.#completionPromise)
            throw new Error('This Instrumentation instance has already been consumed.');

        const startTime = performance.now();
        this.#status.input = this.serializeValue(options?.input);

        const context: InstrumentedCallContext = {
            markFirstByte: () => {
                if (this.#status.durationTimeToFirstByteMs === undefined)
                    this.#status.durationTimeToFirstByteMs = performance.now() - startTime;
            },
        };

        let result: T;
        try {
            result = await callback(context);
        } catch (error: unknown) {
            this.captureException(error, startTime);
            this.#completionPromise = this.record();
            throw error;
        }

        this.#status.durationMs = performance.now() - startTime;
        this.#status.status = options?.status ? options.status(result) : 'Success';
        if (options?.output)
            this.#status.output = this.serializeValue(options.output(result));

        this.#completionPromise = this.record();
        return result;
    }

    /**
     * Executes an instrumented `fetch()`.
     *
     * This method is identical to the Web Platform's `fetch()` method, with the exception that its
     * result and behaviour will be instrumented and stored in the database.
     *
     * @see https://developer.mozilla.org/en-US/docs/Web/API/Window/fetch
     */
    async instrumentedFetch(
        input: RequestInfo | URL, init?: RequestInit, options?: InstrumentedFetchOptions)
        : Promise<Response>
    {
        if (!!this.#completionPromise)
            throw new Error('This Instrumentation instance has already been consumed.');

        const startTime = performance.now();
        this.#status.input = await this.serializeInput(input, init);

        const timeoutSignal = AbortSignal.timeout(options?.timeoutMs ?? kDefaultFetchTimeoutMs);
        const callerSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
        const signal = callerSignal ? AbortSignal.any([ callerSignal, timeoutSignal ])
                                    : timeoutSignal;

        let response: Response;
        try {
            response = await fetch(input, { ...init, signal });
        } catch (error: unknown) {
            this.captureException(error, startTime);
            this.#completionPromise = this.record();
            throw error;
        }

        this.#status.status = response.ok ? 'Success' : 'Failure';
        this.#status.durationTimeToFirstByteMs = performance.now() - startTime;

        this.#completionPromise =
            this.consumeResponse(response.clone(), startTime, options).finally(() => this.record());

        return response;
    }

    // ---------------------------------------------------------------------------------------------

    /**
     * Consumes the cloned response stream in the background to populate `output`, refine
     * `durationTimeToFirstByteMs`, and record `durationMs` without blocking the caller.
     */
    private async consumeResponse(
        response: Response, startTime: number, options?: InstrumentedFetchOptions): Promise<void>
    {
        try {
            const chunks: Uint8Array[] = [];
            let receivedFirstByte = false;

            if (response.body) {
                const reader = response.body.getReader();
                while (true) {
                    const { done, value } = await reader.read();
                    if (!receivedFirstByte && value?.byteLength) {
                        this.#status.durationTimeToFirstByteMs = performance.now() - startTime;
                        receivedFirstByte = true;
                    }
                    if (done)
                        break;

                    if (value && !options?.omitResponseBody)
                        chunks.push(value);
                }
            }

            this.#status.durationMs = performance.now() - startTime;
            this.#status.output = this.serializeOutput(response, chunks);

        } catch (error: unknown) {
            this.captureException(error, startTime);
        }
    }

    /**
     * Populates `#status` when an exception is thrown during an instrumented call or stream read.
     */
    private captureException(error: unknown, startTime: number) {
        this.#status.status = 'Exception';
        this.#status.durationMs = performance.now() - startTime;
        this.#status.exception = error instanceof Error ? error : new Error(String(error));
    }

    /**
     * Serializes the input of a `fetch()` request, including the URL, method, headers, and body.
     */
    private async serializeInput(
        input: RequestInfo | URL, init?: RequestInit): Promise<string | undefined>
    {
        const request = input instanceof Request ? input : undefined;
        const url = request ? request.url : String(input);
        const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();

        const rawHeaders = new Headers(init?.headers ?? request?.headers);
        const headers = Object.fromEntries(rawHeaders.entries());

        let body: unknown;
        const rawBody = init?.body;
        if (typeof rawBody === 'string') {
            body = tryParseJson(rawBody);
        } else if (rawBody instanceof FormData || rawBody instanceof URLSearchParams) {
            body = Object.fromEntries(rawBody.entries());
        } else if (rawBody !== undefined && rawBody !== null) {
            body = String(rawBody);
        } else if (request?.body && !request.bodyUsed) {
            const rawText = await request.clone().text();
            if (rawText.length > 0)
                body = tryParseJson(rawText);
        }

        return this.serializeValue({
            url,
            method,
            ...(Object.keys(headers).length > 0 ? { headers } : {}),
            ...(body !== undefined ? { body } : {}),
        });
    }

    /**
     * Serializes the output of a `fetch()` response, including the status, headers, and body.
     */
    private serializeOutput(response: Response, chunks: Uint8Array[]): string | undefined {
        const headers = Object.fromEntries(response.headers.entries());

        let body: unknown;
        if (chunks.length > 0) {
            const text = Buffer.concat(chunks).toString('utf8');
            if (text.length > 0)
                body = tryParseJson(text);
        }

        return this.serializeValue({
            status: response.status,
            ...(response.statusText ? { statusText: response.statusText } : {}),
            ...(Object.keys(headers).length > 0 ? { headers } : {}),
            ...(body !== undefined ? { body } : {}),
        });
    }

    /**
     * Serializes an arbitrary `value` as JSON (supporting `bigint` and `Set`), truncated to fit
     * within MariaDB's `TEXT` column byte limit. Returns `undefined` when `value` is `undefined`.
     */
    private serializeValue(value: unknown): string | undefined {
        if (value === undefined)
            return undefined;

        if (typeof value === 'string')
            return truncateToByteLength(value);

        const serialized = JSON.stringify(value, (_key, entry: unknown) => {
            if (typeof entry === 'bigint')
                return entry.toString();
            if (entry instanceof Set)
                return [ ...entry ];

            return entry;
        });

        return serialized !== undefined ? truncateToByteLength(serialized) : undefined;
    }

    /**
     * Records the instrumented call to the database. A query will be executed immediately, as we
     * cannot rely on Next.js being on the call path for use of e.g. `after()`.
     */
    private async record() {
        if (process.env.VITEST_POOL_ID && !isMockConnection())
            return;

        try {
            const exception = this.#status.exception;
            const cause = exception?.cause;

            const dbInstance = db;
            await dbInstance.insertInto(tIntegrationsLogs)
                .set({
                    logDate: dbInstance.currentZonedDateTime(),
                    logIntegration: this.#context.integration,
                    logOperation: this.#context.operation,
                    logUserId: this.#context.userId,
                    logTaskId: this.#context.taskId,
                    logStatus: this.#status.status,
                    logInput: this.#status.input,
                    logOutput: this.#status.output,
                    logDurationMs: this.#status.durationMs,
                    logDurationTtfbMs: this.#status.durationTimeToFirstByteMs,
                    logErrorName: exception ? truncateToByteLength(exception.name) : undefined,
                    logErrorMessage:
                        exception ? truncateToByteLength(exception.message) : undefined,
                    logErrorCause:
                        cause ? this.serializeValue(cause instanceof Error ? String(cause) : cause)
                              : undefined,
                    logErrorStack:
                        exception?.stack ? truncateToByteLength(exception.stack) : undefined,
                })
                .executeInsert();
        } catch (error) {
            console.error('Unable to record integration instrumentation log:', error);
        }
    }
}

/**
 * Parses `text` as JSON when valid, falling back to the raw string otherwise.
 */
function tryParseJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}
