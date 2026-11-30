# skilldoorman

[![CI](https://github.com/jaymsoni/skilldoorman/actions/workflows/ci.yml/badge.svg)](https://github.com/jaymsoni/skilldoorman/actions/workflows/ci.yml)

Repository: https://github.com/jaymsoni/skilldoorman

skilldoorman is an open-source CLI that scans, scores, and pins Agent Skills (SKILL.md) for Claude Code, Cursor, and Codex before install.

Unrelated to other tools named SkillGuard; formerly developed under that name.

- Deterministic, evidence-backed rules (no ML)
- Quality rubric v0 (structure only)
- `skill-lock.json` content-hash lockfile
- Safe install into target agent skill paths (dry-run to `.skilldoorman-out/` by default)

Apache-2.0 licensed.

## Install

Requires Node.js 22.12 or newer.

Until the package is published to npm, run from GitHub (repo is still named SkillGuard):

```bash
npx -y github:jaymsoni/SkillGuard scan ./path/to/skill
npx -y github:jaymsoni/SkillGuard lock ./path/to/skill
npx -y github:jaymsoni/SkillGuard install ./path/to/skill --target cursor
```

After `npm publish` as `skilldoorman`:

```bash
npm install -g skilldoorman
# or: npx skilldoorman …
```

From source:

```bash
git clone https://github.com/jaymsoni/SkillGuard.git
cd SkillGuard
npm ci
npm run build
npm link      # optional: puts `skilldoorman` on your PATH; or run: node dist/cli.cjs
```

## Usage

- Scan one skill or a directory of skills:

```bash
skilldoorman scan ./path/to/skill
skilldoorman scan ./path/to/skills --format json
```

**Default policy:** exit code is non-zero when **critical or high** findings are present (so prompt-injection SG001 fails the scan). Relax with `--fail-on critical` to fail only on critical findings:

```bash
skilldoorman scan ./path/to/skill --fail-on critical
```

- Write a lockfile (per-skill `skill-lock.json`):

```bash
skilldoorman lock ./path/to/skills
```

- Install a locked and verified skill (default installs to `./.skilldoorman-out/target-<name>/`):

```bash
skilldoorman install ./path/to/skill --target cursor
skilldoorman install ./path/to/skill --target claude --out-dir ./sandbox
```

Install uses the **same policy** as scan (fails on critical/high by default; pass `--fail-on critical` to relax). It also refuses unless `skill-lock.json` exists and its content hash matches the current files. Expected refusals print a single `error: …` line (no stack trace) and exit 1.

Real target directories (documented only):

- Cursor: `~/.cursor/skills/`
- Generic agents: `~/.agents/skills/`
- Claude (personal): `~/.claude/skills/`
- Claude (project): `.claude/skills/`

## What is a Skill?

A skill is a directory with `SKILL.md` (YAML frontmatter: required `name` + `description`; optional `license`, `compatibility`, `metadata`, `allowed-tools`) plus optional `scripts/`, `references/`, `assets/` per the [Agent Skills spec](https://agentskills.io/specification).

## Detectors (v0)

Deterministic pattern rules with file+line evidence (markdown instructions and scripts):

- **SG001** Prompt injection phrases (e.g. "ignore previous instructions", system-message impersonation) — severity **high**
- **SG050** Obfuscation: base64 blobs that decode to shell, zero-width Unicode
- **SG100** Remote execution: `curl|bash`, `wget|sh`, `eval $(echo … | base64 -d)` — **critical**
- **SG120** Suspicious downloads: password-protected archives, curl to raw IP
- **SG200** Hardcoded secrets: common API key patterns (`sk-…`, `AKIA…`, `ghp_…`, Slack, private keys). Placeholders like `YOUR_*`, `EXAMPLE`, `XXXX` are ignored.
- **SG210** Credential/secret file access: `~/.ssh/*`, `~/.aws/credentials`, `.env*`, browser cookie stores, kube/docker/gcloud/azure credential paths (negated “never/don’t” guidance is skipped)
- **SG220** Exfiltration: sending file/secret contents to external URLs via `curl`/`wget`/`fetch`/POST (including instructed read-and-POST)
- Missing/invalid `SKILL.md` frontmatter (name rules and description length)
- **SG300** allowed-tools abuse (flags direct shell/exec tools conservatively)

## Policy

| Mode | Flag | Fails on |
|------|------|----------|
| **Default** | (none) | `critical`, `high` |
| Relaxed | `--fail-on critical` | `critical` only |
| Custom | `--fail-on critical,high,medium` | listed severities |

`scan` and `install` share this policy so a high finding that fails scan also blocks install.

## Quality Rubric (v0)

Simple structural score 0–100:

- Frontmatter valid (30)
- Description length reasonable (0/10/20)
- Body present (20)
- License present (5)
- Compatibility listed (5)
- Referenced files under `scripts/`, `references/`, `assets/` exist (up to 20)

## GitHub Action Example

`.github/workflows/ci.yml` runs build, tests, and scans this repo's fixtures (the clean fixture must pass; the intentionally malicious fixtures must fail). To add skilldoorman to your own repo:

```yaml
- uses: actions/setup-node@v4
  with:
    node-version: '22'
- run: npx -y github:jaymsoni/SkillGuard scan skills --format json
```

The job fails on critical or high findings (default policy).

## Threat Model & Positioning

skilldoorman is not a guarantee of safety. It enforces deterministic checks and a content hash. Think "npm audit" for Agent Skills: "scanned on date X" — not "safe forever". It differs from Snyk mcp-scan (PoS) by avoiding ML heuristics and focusing on transparent, reproducible rules plus a lockfile and install gate.

## Differences vs Snyk mcp-scan

- No ML; deterministic regex/rule-based detections
- No SaaS backend; runs locally
- Adds a `skill-lock.json` content hash to gate installs

## Local CI-equivalent

Run the project tests like CI:

```bash
npm ci
npm run build
npm test
node dist/cli.cjs scan tests/fixtures/skills/clean-skill --format json   # exits 0
npm run scan:ci   # scans all fixtures; exits 1 by design (malicious fixtures)
```

## FAQ

- How do I check if a Claude skill is safe?
  - Run: `skilldoorman scan /path/to/skill` (or a folder of skills). Exit code is non-zero if critical or high findings are present. For JSON, append `--format json`. Use `--fail-on critical` to only fail on critical.

- How do I pin/lock Agent Skills?
  - Run: `skilldoorman lock /path/to/skills`. This writes a per-skill `skill-lock.json` (one file inside each skill directory) with a content hash that must match at install time.

- Where do Claude skills live?
  - Personal: `~/.claude/skills/`. Project-local: `.claude/skills/`.

- How do I install a locked, verified skill?
  - `skilldoorman install /path/to/skill --target claude` (or `cursor`, `agents`). By default, files are copied to `./.skilldoorman-out/target-<name>/`; use `--out-dir` to choose a directory. Installation is gated by a passing scan (critical+high by default) and matching lock hash.

- How does skilldoorman compare to Cisco skill-scanner / NVIDIA SkillSpector / Snyk agent-scan?
  - skilldoorman is a lightweight, deterministic scanner plus a lockfile and gated install. Those tools go deeper on dynamic/semantic detection. Use skilldoorman for fast, reproducible checks and provenance; use the others when you need deeper analysis.

## License

Apache-2.0
