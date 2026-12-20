// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { stripVTControlCharacters } from 'node:util';

/**
 * Relative path under the repository root where passing verification stamps are recorded.
 */
export const kVerifyStampRelativePath = '.git/last-verify.json';

const kIsWindows = process.platform === 'win32';
const kNpmCommand = kIsWindows ? 'npm.cmd' : 'npm';
const kNpxCommand = kIsWindows ? 'npx.cmd' : 'npx';
const kRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Formats an elapsed duration in milliseconds as `M:SS`.
 */
function formatDurationMs(durationMs) {
    const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
}

/**
 * Formats a parsed integer count using comma thousands separators, or `'?'` when unavailable.
 */
function formatCount(value) {
    return typeof value === 'number' && Number.isFinite(value)
        ? value.toLocaleString('en-US')
        : '?';
}

/**
 * Computes a SHA-256 fingerprint of all dirty or untracked non-Markdown files in `repoRoot`.
 * Returns `null` when `repoRoot` is not a Git working tree.
 */
export function computeVerifiableFingerprint(repoRoot = kRepoRoot) {
    try {
        const head = execFileSync('git', [ 'rev-parse', 'HEAD' ], {
            cwd: repoRoot,
            encoding: 'utf8',
            stdio: [ 'ignore', 'pipe', 'ignore' ],
        }).trim();

        const rawStatus = execFileSync(
            'git', [ 'status', '--porcelain=v1', '-z', '-uall', '--no-renames' ], {
                cwd: repoRoot,
                encoding: 'utf8',
                stdio: [ 'ignore', 'pipe', 'ignore' ],
            });

        const entries = rawStatus.split('\0').filter(Boolean);
        const records = [ /* none */ ];

        for (let index = 0; index < entries.length; ++index) {
            const entry = entries[index];
            const status = entry.slice(0, 2);
            const relPath = entry.slice(3).replaceAll('\\', '/');
            if (!relPath || relPath.endsWith('.md'))
                continue;

            const fullPath = join(repoRoot, relPath);
            const contentHash = existsSync(fullPath)
                ? createHash('sha256').update(readFileSync(fullPath)).digest('hex')
                : 'DELETED';

            records.push(`${status}:${relPath}:${contentHash}`);
        }

        records.sort();

        if (!records.length)
            return { fileCount: 0, fingerprint: 'CLEAN', head };

        const fingerprint = createHash('sha256').update(records.join('\n')).digest('hex');
        return { fileCount: records.length, fingerprint, head };
    } catch {
        return null;
    }
}

/**
 * Runs a single child command and resolves with `{ code, durationMs, output }`.
 */
function runCommand(label, command, args) {
    const startedAt = performance.now();

    return new Promise(resolvePromise => {
        const child = spawn(command, args, {
            cwd: kRepoRoot,
            env: {
                ...process.env,
                FORCE_COLOR: '0',
                NEXT_TELEMETRY_DISABLED: '1',
            },
            shell: kIsWindows,
            stdio: [ 'ignore', 'pipe', 'pipe' ],
        });

        const chunks = [ /* none */ ];
        child.stdout.on('data', chunk => chunks.push(chunk));
        child.stderr.on('data', chunk => chunks.push(chunk));

        child.on('error', error => {
            resolvePromise({
                code: 1,
                durationMs: performance.now() - startedAt,
                label,
                output: String(error),
            });
        });

        child.on('close', code => {
            const rawOutput = Buffer.concat(chunks).toString('utf8');
            resolvePromise({
                code: code ?? 1,
                durationMs: performance.now() - startedAt,
                label,
                output: stripVTControlCharacters(rawOutput),
            });
        });
    });
}

/**
 * Runs `steps` sequentially, stopping at the first non-zero exit code.
 */
async function runSequentialTrack(steps) {
    const results = [ /* none */ ];
    for (let index = 0; index < steps.length; ++index) {
        const step = steps[index];
        const result = await runCommand(step.label, step.command, step.args);
        results.push(result);
        if (result.code !== 0)
            break;
    }

    return results;
}

/**
 * Parses metric counts from command outputs for verification and release summaries.
 */
function parseMetrics(resultsByLabel) {
    const buildOutput = resultsByLabel.get('next build')?.output ?? '';
    const routeMatches = buildOutput.match(/^[┌├└]\s+\S+\s+\//gm);

    const lintOutput = resultsByLabel.get('lint')?.output ?? '';
    const lintMatch = lintOutput.match(/Checked\s+(\d+)\s+files/);

    const testOutput = resultsByLabel.get('unit tests')?.output ?? '';
    const testMatch = testOutput.match(/Tests\s+(\d+)\s+passed/);

    const e2eOutput = resultsByLabel.get('e2e tests')?.output ?? '';
    const e2ePassedMatch = e2eOutput.match(/(\d+)\s+passed/);
    const e2eSkippedMatch = e2eOutput.match(/(\d+)\s+skipped/);
    const e2ePassed = e2ePassedMatch ? Number.parseInt(e2ePassedMatch[1], /* radix= */ 10) : null;
    const e2eSkipped = e2eSkippedMatch ? Number.parseInt(e2eSkippedMatch[1], /* radix= */ 10) : 0;

    return {
        e2ePassed,
        e2eTotal: e2ePassed !== null ? e2ePassed + e2eSkipped : null,
        lintFiles: lintMatch ? Number.parseInt(lintMatch[1], /* radix= */ 10) : null,
        routes: routeMatches ? routeMatches.length : null,
        unitTests: testMatch ? Number.parseInt(testMatch[1], /* radix= */ 10) : null,
    };
}

/**
 * Writes `.git/last-verify.json` when running inside a Git checkout.
 */
function writeVerifyStamp() {
    const snapshot = computeVerifiableFingerprint(kRepoRoot);
    if (!snapshot || !existsSync(join(kRepoRoot, '.git')))
        return;

    const stampPath = join(kRepoRoot, kVerifyStampRelativePath);
    writeFileSync(stampPath, `${JSON.stringify({
        ...snapshot,
        verifiedAt: new Date().toISOString(),
    }, null, 2)}\n`);
}

/**
 * Executes all verification tracks and prints a concise summary (and release block on
 * `--with-e2e`).
 */
async function main() {
    const withE2e = process.argv.includes('--with-e2e');
    const overallStart = performance.now();

    const tracks = await Promise.all([
        runSequentialTrack([
            {
                label: 'next build',
                command: kNpxCommand,
                args: [ 'next', 'build', '--experimental-build-mode', 'compile' ],
            },
            {
                label: 'tsc',
                command: kNpxCommand,
                args: [ 'tsc', '--noEmit' ],
            },
        ]),
        runSequentialTrack([
            { label: 'lint', command: kNpmCommand, args: [ 'run', 'lint' ] },
        ]),
        runSequentialTrack([
            { label: 'unit tests', command: kNpmCommand, args: [ 'run', 'test' ] },
        ]),
        runSequentialTrack([
            { label: 'circular', command: kNpmCommand, args: [ 'run', 'circular' ] },
            { label: 'knip', command: kNpxCommand, args: [ '--yes', 'knip' ] },
        ]),
    ]);

    const allResults = tracks.flat();
    if (withE2e && allResults.every(result => result.code === 0)) {
        const e2eResult = await runCommand('e2e tests', kNpmCommand, [ 'run', 'test:e2e' ]);
        allResults.push(e2eResult);
    }

    const failed = allResults.filter(result => result.code !== 0);
    if (failed.length > 0) {
        for (let index = 0; index < failed.length; ++index) {
            const failure = failed[index];
            console.error(
                `\n=== FAILED: ${failure.label} (exit ${failure.code}, ` +
                `${formatDurationMs(failure.durationMs)}) ===\n${failure.output.trim()}`);
        }

        process.exitCode = 1;
        return;
    }

    writeVerifyStamp();

    const byLabel = new Map(allResults.map(result => [ result.label, result ]));
    const metrics = parseMetrics(byLabel);
    const buildDuration = formatDurationMs(
        (byLabel.get('next build')?.durationMs ?? 0) + (byLabel.get('tsc')?.durationMs ?? 0));
    const lintDuration = formatDurationMs(byLabel.get('lint').durationMs);
    const unitDuration = formatDurationMs(byLabel.get('unit tests').durationMs);
    const circularDuration = formatDurationMs(byLabel.get('circular').durationMs);
    const knipDuration = formatDurationMs(byLabel.get('knip').durationMs);

    console.log(`Build + tsc: Passed (${formatCount(metrics.routes)} routes) in ${buildDuration}`);
    console.log(`Lint: Passed ${formatCount(metrics.lintFiles)} files in ${lintDuration}`);
    console.log(`Unit tests: Passed ${formatCount(metrics.unitTests)} tests in ${unitDuration}`);
    console.log(`Circular dependencies: Passed in ${circularDuration}`);
    console.log(`Knip: Passed in ${knipDuration}`);

    if (withE2e && byLabel.has('e2e tests')) {
        const e2eDuration = formatDurationMs(byLabel.get('e2e tests').durationMs);
        const e2eSummary = `${formatCount(metrics.e2ePassed)}/${formatCount(metrics.e2eTotal)}`;
        console.log(`E2E tests: Passed ${e2eSummary} tests in ${e2eDuration}`);
        console.log('\n--- Release commit statistics ---');
        const lintCount = formatCount(metrics.lintFiles);
        const unitCount = formatCount(metrics.unitTests);
        console.log(`Build time: ${buildDuration} minutes (no issues)`);
        console.log(`Next.js routes: ${formatCount(metrics.routes)}`);
        console.log(`Lint: Passed ${lintCount} files in ${lintDuration} minutes`);
        console.log(`E2E tests: Passed ${e2eSummary} tests in ${e2eDuration} minutes`);
        console.log(`Vite tests: Passed ${unitCount} tests in ${unitDuration} minutes`);
        console.log(`Knip: Passed in ${knipDuration} minutes`);
        console.log(`Circular dependencies: Passed in ${circularDuration} minutes`);
    }

    const totalDuration = formatDurationMs(performance.now() - overallStart);
    console.log(`Total wall-clock verification time: ${totalDuration}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
    await main();
