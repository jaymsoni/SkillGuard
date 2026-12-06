#!/usr/bin/env node
import { Command } from 'commander';
import path from 'node:path';
import fs from 'node:fs';
// minimal color helpers to avoid ESM/CJS interop issues
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  gray: '\x1b[90m',
  bold: '\x1b[1m'
};
const color = (c: keyof typeof colors, s: string) => `${colors[c]}${s}${colors.reset}`;
import { scanPath } from '../core/scan.js';
import { writeLock } from '../core/lock.js';
import { installSkill, InstallTarget } from '../core/install.js';
import { DEFAULT_FAIL_ON, parseFailOn } from '../core/policy.js';
import { VERSION } from '../version.js';

const FAIL_ON_HELP = `comma-separated severities that fail policy (default: ${DEFAULT_FAIL_ON.join(',')}; use --fail-on critical to relax)`;

const program = new Command();
program
  .name('skilldoorman')
  .description('Scan Agent Skills for security issues, score, lock, and safe-install')
  .version(VERSION)
  .showHelpAfterError(true)
  .showSuggestionAfterError(true);

program
  .command('scan')
  .argument('<path>', 'Skill directory or a directory of skills')
  .option('--format <fmt>', 'output format: human|json', 'human')
  .option('--fail-on <levels>', FAIL_ON_HELP, DEFAULT_FAIL_ON.join(','))
  .action((p: string, opts: { format: 'human' | 'json'; failOn: string }) => {
    try {
      const abs = path.resolve(p);
      const policyFailOn = parseFailOn(opts.failOn);
      const summary = scanPath(abs, { policyFailOn });
      if (opts.format === 'json') {
        process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
      } else {
        printHuman(summary);
      }
      process.exitCode = summary.policy.failed ? 1 : 0;
    } catch (err) {
      fail(err);
    }
  });

program
  .command('lock')
  .argument('<path>', 'Skill directory or a directory of skills')
  .action((p: string) => {
    try {
      const abs = path.resolve(p);
      const skills = findSkillDirs(abs);
      for (const dir of skills) {
        writeLock(dir);
        console.log(color('green', `lock written:`), path.join(dir, 'skill-lock.json'));
      }
    } catch (err) {
      fail(err);
    }
  });

program
  .command('install')
  .argument('<skill-dir>', 'Skill directory')
  .option('--target <t>', 'cursor|claude|agents', 'cursor')
  .option('--out-dir <d>', 'output directory (default: ./.skilldoorman-out)')
  .option('--fail-on <levels>', FAIL_ON_HELP, DEFAULT_FAIL_ON.join(','))
  .action((p: string, opts: { target: InstallTarget; outDir?: string; failOn: string }) => {
    try {
      const abs = path.resolve(p);
      const policyFailOn = parseFailOn(opts.failOn);
      const res = installSkill(abs, opts.target, { outDir: opts.outDir, policyFailOn });
      console.log(color('green', 'Installed to'), res.installedPath);
      console.log(color('gray', 'Real target dir (documented):'), res.targetReal);
    } catch (err) {
      fail(err);
    }
  });

program.parseAsync(process.argv).catch((err) => {
  // Commander unknown-command / help errors already print; ensure non-zero exit.
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: string }).code;
    if (code === 'commander.unknownCommand' || code === 'commander.helpDisplayed') {
      process.exitCode = 1;
      return;
    }
  }
  fail(err);
});

function fail(err: unknown): never {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(color('red', 'error:'), msg);
  process.exit(1);
}

function findSkillDirs(root: string): string[] {
  const stat = fs.statSync(root);
  if (stat.isDirectory()) {
    if (fs.existsSync(path.join(root, 'SKILL.md'))) return [root];
    return fs.readdirSync(root, { withFileTypes: true })
      .filter(e => e.isDirectory() && fs.existsSync(path.join(root, e.name, 'SKILL.md')))
      .map(e => path.join(root, e.name));
  }
  throw new Error('path must be a directory');
}

function printHuman(summary: ReturnType<typeof scanPath>) {
  const fail = summary.policy.failed;
  console.log(fail ? color('red', `Policy FAILED.`) : color('green', `Policy PASSED.`));
  console.log(`Scanned ${summary.totals.skills} skill(s); Findings: ${summary.totals.findings}`);
  console.log(color('gray', `Policy fail-on: ${summary.policy.failOn.join(', ')}`));
  for (const s of summary.skills) {
    const sev = s.severitySummary;
    const order: Array<keyof typeof sev> = ['critical','high','medium','low','info'];
    const worst = order.find(k => sev[k] > 0) || 'none';
    console.log(`\n${color('bold', s.name)} (${s.path})`);
    console.log(`  Frontmatter: ${s.validFrontmatter ? color('green', 'valid') : color('red', 'invalid')}`);
    console.log(`  Quality: ${s.qualityScore}/100  Severity: ${worst}`);
    for (const f of s.findings) {
      const sevColor: 'red' | 'yellow' | 'gray' = f.severity === 'critical' ? 'red' : f.severity === 'high' ? 'yellow' : 'gray';
      console.log(`   - [${color(sevColor, f.severity)}] ${f.ruleId} ${f.file}:${f.line} - ${f.message}`);
    }
  }
}
