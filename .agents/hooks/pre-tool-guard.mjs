// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const kRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const kNpmAuditForceRegex = /\bnpm(?:\.cmd)?\s+audit\s+fix\b[\s\S]*--force\b/;
const kGitPushSubcommandRegex =
    /\bgit\s+(?:-[cC]\s+(?:'[^']*'|"[^"]*"|\S+)\s+|-\S+\s+)*push(?:\s|$)/;
const kGitForceFlagRegex = /(?:--force(?:-with-lease)?|(?:^|\s)-[a-zA-Z]*f\b)/;
const kGitCommitSubcommandRegex =
    /\bgit\s+(?:-[cC]\s+(?:'[^']*'|"[^"]*"|\S+)\s+|-\S+\s+)*commit(?:\s|$)/;

/**
 * Reads a single Git configuration key from `cwd`, returning an empty string when unset.
 */
function readGitConfig(key, cwd) {
    try {
        return execFileSync('git', [ 'config', '--get', key ], {
            cwd,
            encoding: 'utf8',
            stdio: [ 'ignore', 'pipe', 'ignore' ],
        }).trim();
    } catch {
        return '';
    }
}

/**
 * Extracts an inline `-c key=value` override from a `git` command line, if present.
 */
function readInlineGitConfig(commandLine, key) {
    const escapedKey = key.replace('.', '\\.');
    const pattern = new RegExp(
        `(?:^|\\s)-c\\s+(?:'${escapedKey}=([^']*)'|"${escapedKey}=([^"]*)"|${escapedKey}=(\\S+))`);
    const match = commandLine.match(pattern);
    return match ? (match[1] ?? match[2] ?? match[3] ?? '') : '';
}

/**
 * Evaluates a `run_command` tool call and returns a `{ decision, reason? }` PreToolUse response.
 */
function evaluateCommand(commandLine, cwd) {
    if (kNpmAuditForceRegex.test(commandLine)) {
        return {
            decision: 'deny',
            reason:
                'Automatic "npm audit fix --force" is prohibited; triage audit findings manually.',
        };
    }

    if (kGitPushSubcommandRegex.test(commandLine) && kGitForceFlagRegex.test(commandLine)) {
        return {
            decision: 'deny',
            reason: 'Force-pushing to a remote is blocked by the workspace safety hook.',
        };
    }

    if (kGitCommitSubcommandRegex.test(commandLine) && !/--help\b/.test(commandLine)) {
        const name =
            readInlineGitConfig(commandLine, 'user.name') || readGitConfig('user.name', cwd);
        const email =
            readInlineGitConfig(commandLine, 'user.email') || readGitConfig('user.email', cwd);

        if (!name || !email || /noreply@github\.com$/i.test(email) || /^antigravity$/i.test(name)) {
            return {
                decision: 'deny',
                reason:
                    `Git commit author identity is unset or uses a sandbox placeholder ` +
                    `("${name}" <${email}>). Set git config user.name and git config user.email ` +
                    `to the user's real Git identity before committing (see AGENTS.md).`,
            };
        }
    }

    return { decision: 'allow' };
}

let payload = {};
try {
    const raw = readFileSync(0, 'utf8').trim();
    if (raw)
        payload = JSON.parse(raw);
} catch {
    // Fall back to allowing when stdin cannot be parsed.
}

const commandLine = String(payload?.toolCall?.args?.CommandLine ?? '');
const cwd = typeof payload?.cwd === 'string' && payload.cwd ? payload.cwd : kRepoRoot;
const result = evaluateCommand(commandLine, cwd);

process.stdout.write(`${JSON.stringify(result)}\n`);
