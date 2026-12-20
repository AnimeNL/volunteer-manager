// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { dirname, join, resolve } from 'node:path';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { computeVerifiableFingerprint, kVerifyStampRelativePath } from '../../scripts/verify.mjs';

const kRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Resolves the scratch file path storing the working-tree fingerprint at the start of the turn.
 */
function resolveTurnStartStampPath(payload) {
    if (typeof payload?.artifactDirectoryPath === 'string' && payload.artifactDirectoryPath)
        return join(payload.artifactDirectoryPath, 'scratch', '.turn-start-verify.json');

    const rawId = typeof payload?.conversationId === 'string' ? payload.conversationId : 'default';
    const safeId = rawId.replaceAll(/[^a-zA-Z0-9_-]/g, '_');
    return join(kRepoRoot, '.git', `turn-start-verify-${safeId}.json`);
}

/**
 * Reads and parses a JSON file if it exists, returning `null` on missing or malformed content.
 */
function readJsonIfExists(filePath) {
    try {
        if (!existsSync(filePath))
            return null;

        return JSON.parse(readFileSync(filePath, 'utf8'));
    } catch {
        return null;
    }
}

/**
 * Records the working-tree fingerprint at the start of a user turn (`invocationNum === 0`).
 */
function handlePreInvocation(payload) {
    if (payload?.invocationNum === 0) {
        const snapshot = computeVerifiableFingerprint(kRepoRoot);
        if (snapshot) {
            const stampPath = resolveTurnStartStampPath(payload);
            mkdirSync(dirname(stampPath), { recursive: true });
            writeFileSync(stampPath, `${JSON.stringify(snapshot)}\n`);
        }
    }

    return {};
}

/**
 * Blocks normal turn completion once if code/config files changed during the turn without a
 * matching `npm run verify` pass recorded in `.git/last-verify.json`.
 */
function handleStop(payload) {
    if (payload?.continuationActive ||
        payload?.fullyIdle === false ||
        payload?.terminationReason !== 'NO_TOOL_CALL')
    {
        return { decision: 'allow' };
    }

    const current = computeVerifiableFingerprint(kRepoRoot);
    if (!current || current.fileCount === 0)
        return { decision: 'allow' };

    const turnStart = readJsonIfExists(resolveTurnStartStampPath(payload));
    if (turnStart && turnStart.head === current.head &&
        turnStart.fingerprint === current.fingerprint)
    {
        return { decision: 'allow' };
    }

    const lastVerify = readJsonIfExists(join(kRepoRoot, kVerifyStampRelativePath));
    if (lastVerify && lastVerify.head === current.head &&
        lastVerify.fingerprint === current.fingerprint)
    {
        return { decision: 'allow' };
    }

    return {
        decision: 'continue',
        reason:
            'Code or configuration files were modified in this turn without a matching ' +
            'verification pass. Run npm run verify (/self-verify) and /self-review before ' +
            'checking in.',
    };
}

let payload = {};
try {
    const raw = readFileSync(0, 'utf8').trim();
    if (raw)
        payload = JSON.parse(raw);
} catch {
    // Fail open if stdin cannot be parsed.
}

const result = payload?.hookEventName === 'PreInvocation'
    ? handlePreInvocation(payload)
    : handleStop(payload);

process.stdout.write(`${JSON.stringify(result)}\n`);
