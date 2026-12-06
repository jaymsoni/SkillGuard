import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { scanPath, scanSkillDir } from '../src/core/scan.js';
import { DEFAULT_FAIL_ON, parseFailOn, policyFailed } from '../src/core/policy.js';

const FIX = (name: string) => path.join(process.cwd(), 'tests/fixtures/skills', name);

describe('policy defaults', () => {
  it('defaults to failing on critical and high', () => {
    expect(DEFAULT_FAIL_ON).toEqual(['critical', 'high']);
    expect(parseFailOn(undefined)).toEqual(['critical', 'high']);
    expect(parseFailOn('critical')).toEqual(['critical']);
  });

  it('high-severity SG001 fails default policy but passes --fail-on critical', () => {
    const skill = scanSkillDir(FIX('prompt-injection-bad'));
    expect(skill.findings.some((f) => f.ruleId === 'SG001')).toBe(true);
    expect(skill.severitySummary.high).toBeGreaterThan(0);
    expect(policyFailed(skill.severitySummary)).toBe(true);
    expect(policyFailed(skill.severitySummary, ['critical'])).toBe(false);

    const def = scanPath(FIX('prompt-injection-bad'));
    expect(def.policy.failed).toBe(true);
    expect(def.policy.failOn).toEqual(['critical', 'high']);

    const relaxed = scanPath(FIX('prompt-injection-bad'), { policyFailOn: ['critical'] });
    expect(relaxed.policy.failed).toBe(false);
  });
});
