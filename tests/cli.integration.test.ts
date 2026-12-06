import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execa } from 'execa';
import { FIXTURES, copyFixture } from './helpers.js';

const BIN = path.join(process.cwd(), 'dist/cli.cjs');
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')).version;

async function run(args: string[], cwd?: string) {
  return await execa('node', [BIN, ...args], { reject: false, cwd });
}

function stripAnsi(s: string): string {
  return s.replace(/\u001b\[[0-9;]*m/g, '');
}

describe('cli integration', () => {
  it('scan of malicious fixtures exits non-zero', async () => {
    const res = await run(['scan', FIXTURES, '--format', 'json']);
    expect(res.exitCode).toBe(1);
    const json = JSON.parse(res.stdout);
    expect(json.totals.findings).toBeGreaterThan(0);
  });

  it('scan of clean fixture exits zero', async () => {
    const res = await run(['scan', path.join(FIXTURES, 'clean-skill'), '--format', 'json']);
    expect(res.exitCode).toBe(0);
  });

  it('default policy fails high-severity findings; --fail-on critical relaxes', async () => {
    const def = await run(['scan', path.join(FIXTURES, 'prompt-injection-bad'), '--format', 'json']);
    expect(def.exitCode).toBe(1);
    const defJson = JSON.parse(def.stdout);
    expect(defJson.policy.failed).toBe(true);
    expect(defJson.policy.failOn).toEqual(['critical', 'high']);

    const relaxed = await run([
      'scan',
      path.join(FIXTURES, 'prompt-injection-bad'),
      '--format',
      'json',
      '--fail-on',
      'critical'
    ]);
    expect(relaxed.exitCode).toBe(0);
    expect(JSON.parse(relaxed.stdout).policy.failed).toBe(false);
  });

  it('works outside the repo and reports its own version', async () => {
    const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'skilldoorman-cwd-'));
    const res = await run(['scan', path.join(FIXTURES, 'clean-skill'), '--format', 'json'], elsewhere);
    expect(res.exitCode).toBe(0);
    expect(JSON.parse(res.stdout).scannerVersion).toBe(PKG_VERSION);
    const ver = await run(['--version'], elsewhere);
    expect(ver.stdout.trim()).toBe(PKG_VERSION);
  });

  it('install refuses without passing scan and matching lock, succeeds for clean', async () => {
    // malicious should fail
    const bad = await run(['install', path.join(FIXTURES, 'curl-bash-bad')]);
    expect(bad.exitCode).toBe(1);

    // clean: lock then install (on a temp copy so repo fixtures are untouched)
    const cleanDir = copyFixture('clean-skill');
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skilldoorman-out-'));
    const lock = await run(['lock', cleanDir]);
    expect(lock.exitCode).toBe(0);
    const clean = await run(['install', cleanDir, '--out-dir', outDir]);
    expect(clean.exitCode).toBe(0);
    expect(fs.existsSync(path.join(outDir, 'clean-skill'))).toBe(true);
  });

  it('install prints a one-line error (no stack) for expected refusals', async () => {
    const noLock = copyFixture('clean-skill');
    fs.rmSync(path.join(noLock, 'skill-lock.json'), { force: true });
    const missingLock = await run(['install', noLock]);
    expect(missingLock.exitCode).toBe(1);
    expect(stripAnsi(missingLock.stderr)).toMatch(/error:\s*skill-lock\.json not found/i);
    expect(missingLock.stderr).not.toMatch(/at installSkill/);
    expect(missingLock.stderr).not.toMatch(/node_modules\/commander/);

    // high finding should block install even with a matching lock
    const highDir = copyFixture('prompt-injection-bad');
    const locked = await run(['lock', highDir]);
    expect(locked.exitCode).toBe(0);
    const blocked = await run(['install', highDir, '--out-dir', fs.mkdtempSync(path.join(os.tmpdir(), 'skilldoorman-out-'))]);
    expect(blocked.exitCode).toBe(1);
    expect(stripAnsi(blocked.stderr)).toMatch(/error:\s*scan policy failed/i);
    expect(blocked.stderr).not.toMatch(/^\s*at /m);

    // lock hash mismatch
    const cleanDir = copyFixture('clean-skill');
    await run(['lock', cleanDir]);
    fs.appendFileSync(path.join(cleanDir, 'SKILL.md'), '\n# tampered\n');
    const mismatch = await run(['install', cleanDir, '--out-dir', fs.mkdtempSync(path.join(os.tmpdir(), 'skilldoorman-out-'))]);
    expect(mismatch.exitCode).toBe(1);
    expect(stripAnsi(mismatch.stderr)).toMatch(/error:\s*lock hash mismatch/i);
    expect(mismatch.stderr).not.toMatch(/^\s*at /m);
  });

  it('unknown subcommands print an error plus help and exit non-zero', async () => {
    for (const cmd of ['score', 'pin', 'verify']) {
      const res = await run([cmd]);
      expect(res.exitCode).toBeGreaterThan(0);
      const out = `${res.stdout}\n${res.stderr}`;
      expect(out).toMatch(/unknown command/i);
      expect(out).toMatch(/Usage:/i);
    }
  });
});
