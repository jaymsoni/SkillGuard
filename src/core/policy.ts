import type { Severity, SkillScanResult } from '../types/index.js';

/** Default: fail on critical and high findings. Relax with --fail-on critical. */
export const DEFAULT_FAIL_ON: Severity[] = ['critical', 'high'];

const SEVERITY_ORDER: Severity[] = ['info', 'low', 'medium', 'high', 'critical'];

export function parseFailOn(raw: string | undefined): Severity[] {
  if (!raw || !raw.trim()) return [...DEFAULT_FAIL_ON];
  const parts = raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const valid = parts.filter((p): p is Severity => (SEVERITY_ORDER as string[]).includes(p));
  if (valid.length === 0) {
    throw new Error(
      `invalid --fail-on value "${raw}"; use comma-separated severities: ${SEVERITY_ORDER.join(', ')}`
    );
  }
  return valid;
}

export function policyFailed(
  severitySummary: Record<Severity, number>,
  failOn: Severity[] = DEFAULT_FAIL_ON
): boolean {
  return failOn.some((s) => severitySummary[s] > 0);
}

export function skillFailsPolicy(
  skill: Pick<SkillScanResult, 'severitySummary'>,
  failOn: Severity[] = DEFAULT_FAIL_ON
): boolean {
  return policyFailed(skill.severitySummary, failOn);
}

export function policyFailMessage(failOn: Severity[]): string {
  return `scan policy failed: findings at severity ${failOn.join('/')} (or worse configured levels)`;
}
