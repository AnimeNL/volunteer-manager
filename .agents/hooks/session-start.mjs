// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const kRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const kWeekMs = 7 * 24 * 60 * 60 * 1000;

/**
 * Executes a read-only Git command in `kRepoRoot`, returning trimmed stdout or `''` on failure.
 */
function runGit(args) {
    try {
        return execFileSync('git', args, {
            cwd: kRepoRoot,
            encoding: 'utf8',
            stdio: [ 'ignore', 'pipe', 'ignore' ],
        }).trim();
    } catch {
        return '';
    }
}

/**
 * Checks at most once per UTC day whether a weekly minor release is due.
 */
function checkMinorReleaseDue() {
    const gitDir = join(kRepoRoot, '.git');
    if (!existsSync(gitDir))
        return null;

    const todayUtc = new Date().toISOString().slice(0, 10);
    const stampPath = join(gitDir, 'last-release-prompt');
    if (existsSync(stampPath) && readFileSync(stampPath, 'utf8').trim() === todayUtc)
        return null;

    let version = '';
    try {
        const pkg = JSON.parse(readFileSync(join(kRepoRoot, 'package.json'), 'utf8'));
        version = String(pkg.version ?? '');
    } catch {
        return null;
    }

    const match = version.match(/^(\d+)\.(\d+)\.\d+$/);
    if (!match)
        return null;

    const major = Number.parseInt(match[1], /* radix= */ 10);
    const currentMinor = Number.parseInt(match[2], /* radix= */ 10);

    const tagDateIso = runGit([
        'for-each-ref', '--format=%(creatordate:iso-strict)', `refs/tags/v${major}.0.0`,
    ]);
    const tagTimestamp = tagDateIso ? Date.parse(tagDateIso) : Number.NaN;
    if (!Number.isFinite(tagTimestamp))
        return null;

    writeFileSync(stampPath, `${todayUtc}\n`);

    const expectedMinor = Math.floor((Date.now() - tagTimestamp) / kWeekMs);
    if (expectedMinor <= currentMinor)
        return null;

    const tags = runGit([ 'tag', '--list', `v${major}.*`, '--sort=-v:refname' ]);
    const latestTag = tags.split(/\r?\n/)[0]?.trim();
    if (!latestTag)
        return null;

    const commitsSinceLatest = Number.parseInt(
        runGit([ 'rev-list', `${latestTag}..HEAD`, '--count' ]), /* radix= */ 10);
    if (!Number.isFinite(commitsSinceLatest) || commitsSinceLatest <= 0)
        return null;

    const targetVersion = `v${major}.${expectedMinor}.0`;
    return `Weekly minor release ${targetVersion} is due (current version: v${version}). ` +
        `Alongside your next check-in, ask the user whether they would like to tag ` +
        `${targetVersion} via a self subagent running the release-minor skill.`;
}

const notices = [ /* none */ ];

if (runGit([ 'status', '--porcelain' ])) {
    notices.push(
        'The working tree already has uncommitted changes from earlier work. Per AGENTS.md, ' +
        'confirm the user\'s intentions before starting unrelated changes.');
}

const releaseNotice = checkMinorReleaseDue();
if (releaseNotice)
    notices.push(releaseNotice);

if (!notices.length) {
    process.stdout.write('{}\n');
} else {
    process.stdout.write(`${JSON.stringify({
        injectSteps: [
            {
                systemMessage: {
                    systemMessage: notices.join('\n\n'),
                },
            },
        ],
    })}\n`);
}
