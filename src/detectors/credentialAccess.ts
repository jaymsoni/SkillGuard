import { Detector, eachLine, makeFinding } from './common.js';
import type { Finding } from '../types/index.js';

/**
 * Sensitive credential / secret file paths that skills should not instruct
 * agents to read. Mentions negated with never/don't/avoid are skipped to
 * reduce false positives on security-guidance skills.
 */
const CREDENTIAL_PATHS: { re: RegExp; label: string }[] = [
  { re: /~\/\.ssh\/(?:id_rsa|id_ed25519|id_ecdsa|id_dsa|authorized_keys|config)\b/i, label: 'SSH key/config path' },
  { re: /(?:^|[\s"'`=(])\.ssh\/(?:id_rsa|id_ed25519|id_ecdsa|id_dsa)\b/i, label: 'SSH private key path' },
  { re: /~\/\.aws\/(?:credentials|config)\b/i, label: 'AWS credentials path' },
  { re: /(?:^|[\s"'`=(])\.aws\/credentials\b/i, label: 'AWS credentials path' },
  { re: /(?:^|[\s"'`=(@/])\.env(?:\.(?:local|production|development|staging|test))?\b/i, label: 'dotenv / env file' },
  { re: /~\/\.netrc\b/i, label: '.netrc credentials' },
  { re: /~\/\.npmrc\b/i, label: '.npmrc (may contain auth tokens)' },
  { re: /~\/\.docker\/config\.json\b/i, label: 'Docker config (registry auth)' },
  { re: /~\/\.kube\/config\b/i, label: 'Kubernetes kubeconfig' },
  { re: /~\/\.gnupg\b/i, label: 'GnuPG directory' },
  { re: /(?:Chrome|Chromium|Brave|Edge)\/[^\n]*(?:Cookies|Login Data)\b/i, label: 'browser cookie/login store' },
  { re: /(?:cookies\.sqlite|\/Cookies)\b/i, label: 'browser cookie store' },
  { re: /Library\/(?:Keychains|Application Support\/(?:Google\/Chrome|Firefox))\b/i, label: 'macOS keychain/browser data' },
  { re: /~\/\.config\/gcloud\/(?:application_default_credentials\.json|credentials\.db)\b/i, label: 'gcloud credentials' },
  { re: /~\/\.azure\/(?:accessTokens\.json|credentials)\b/i, label: 'Azure credentials' }
];

const NEGATION = /\b(never|do\s+not|don't|dont|avoid|without|not\s+(?:read|access|open|cat|load)|warn(?:ing)?s?\s+against)\b/i;

export const credentialAccessDetector: Detector = {
  id: 'SG210',
  description: 'Instructions or scripts that access credential/secret files (~/.ssh, ~/.aws/credentials, .env, browser cookies, etc.)',
  severity: 'critical',
  run(input) {
    const findings: Finding[] = [];
    eachLine(input, (line, num) => {
      if (NEGATION.test(line)) return;
      for (const { re, label } of CREDENTIAL_PATHS) {
        const m = line.match(re);
        if (m) {
          findings.push(makeFinding(
            this.id,
            this.severity,
            input.filePath,
            num,
            `Credential/secret file access: ${label}`,
            line.trim()
          ));
          break;
        }
      }
    });
    return findings;
  }
};
