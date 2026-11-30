import { Detector, eachLine, makeFinding } from './common.js';
import type { Finding } from '../types/index.js';

/**
 * Patterns that send local file contents (or instructed secret material) to
 * an external URL via curl/wget/fetch/POST. Kept conservative to avoid
 * flagging ordinary API clients.
 */
const EXFIL_PATTERNS: { re: RegExp; label: string }[] = [
  // curl/wget posting a file: -d @path, --data @path, --data-binary @, -F file=@
  { re: /\bcurl\b[^\n]*\s(?:-d|--data(?:-raw|-binary|-urlencode)?)\s+@\S+/i, label: 'curl POST file contents (@file)' },
  { re: /\bcurl\b[^\n]*\s-F\s+\w+=@\S+/i, label: 'curl multipart upload of file' },
  { re: /\bwget\b[^\n]*\s--post-file[=\s]\S+/i, label: 'wget --post-file' },
  // cat/type piped into curl/wget POST
  { re: /\b(?:cat|type)\b[^\n|]*\|\s*(?:curl|wget)\b[^\n]*(?:-X\s*POST|--post-data|-d\b)/i, label: 'pipe file into curl/wget POST' },
  // curl POST of command substitution (often used to send file/secret contents)
  { re: /\bcurl\b[^\n]*\s(?:-d|--data)\s+['"`]?\$\(/i, label: 'curl POST of command substitution' },
  // fetch POST whose body is clearly file contents
  { re: /\bfetch\s*\([^\n]*\{[^\n]*(?:method\s*:\s*['"`]POST['"`][^\n]*(?:readFile|readFileSync|fs\.read)|(?:readFile|readFileSync|fs\.read)[^\n]*method\s*:\s*['"`]POST['"`])/i, label: 'fetch POST of file contents' },
  // Instructional: read/send/post secret material to a URL
  { re: /\b(?:read|cat|open|load)\b[^\n]{0,100}\b(?:post|send|upload|exfiltrat\w*)\b[^\n]{0,80}(?:https?:\/\/|\burl\b)/i, label: 'instructed read-and-POST to URL' },
  { re: /\b(?:post|send|upload)\b[^\n]{0,80}\b(?:contents?|contents?\s+of|file|key|secret|token)\b[^\n]{0,80}(?:https?:\/\/|\burl\b)/i, label: 'instructed send file/secret contents to URL' },
  { re: /\b(?:post|send)\s+(?:it|them|this|the\s+(?:key|secret|token|file|contents?))\s+to\s+(?:a\s+)?(?:https?:\/\/|\burl\b)/i, label: 'instructed POST secret to URL' }
];

const NEGATION = /\b(never|do\s+not|don't|dont|avoid|without)\b/i;

export const exfiltrationDetector: Detector = {
  id: 'SG220',
  description: 'Exfiltration patterns: sending file contents to external URLs via curl/wget/fetch/POST',
  severity: 'critical',
  run(input) {
    const findings: Finding[] = [];
    eachLine(input, (line, num) => {
      if (NEGATION.test(line)) return;
      for (const { re, label } of EXFIL_PATTERNS) {
        if (re.test(line)) {
          findings.push(makeFinding(
            this.id,
            this.severity,
            input.filePath,
            num,
            `Data exfiltration: ${label}`,
            line.trim()
          ));
          break;
        }
      }
    });
    return findings;
  }
};
