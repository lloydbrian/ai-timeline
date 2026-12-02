# Threat model: ai-timeline

| Field | Value |
|---|---|
| reviewed_on | 2026-12-02 |
| reviewed_by | lloydbrian |
| method | STRIDE |
| scope | Phase 1: the repository, its data, its scripts and its CI. Extended at each phase (decision D24). |

The repository is public. In Phase 1 nothing is served: the site, its hosting and the daily content check come in later phases (see "Later phases" below). The assets are the data and its evidence rule (ADR-003), the CI and its token, the operator's machine, and the private design package.

Claude drafted this model; the operator reviews it and fills in `reviewed_on` and `reviewed_by`. Until then the security check reports SEC-T4.

## Entry points

| Id | Entry point | Trust boundary | Auth |
|---|---|---|---|
| EP-1 | A pull request, from a branch or a fork | contributor → GitHub Actions (CI, read-only token) | none |
| EP-2 | A data change merged to main (`data/`) | contributor → the published data | required |
| EP-3 | npm packages and their updates (Dependabot) | npm registry → the operator's machine and CI | none |
| EP-4 | GitHub Actions used by CI | action repositories → CI | none |
| EP-5 | The design package read by the import scripts | the operator's files → `scripts/data/` (the reference script runs in node:vm) | required |
| EP-6 | The token drift check's fetch (off, ADR-005) | the showcase site → `packages/tokens/check-drift.mjs` | none |
| EP-7 | The throwaway copies made by the negative controls and the script tests | the repository → the system's temporary folder | required |

## Threats

| Id | Entry point | STRIDE | Threat | Mitigation | Status |
|---|---|---|---|---|---|
| TH-1 | EP-1 | E | A pull request changes a workflow to gain write access or secrets: the privileged pull-request trigger, write permissions, a secret, or a `${{ }}` expression in a script that runs a PR title or branch name | Read-only token, no secrets, no privileged trigger, values passed through `env:` only, checked by WF-1 to WF-5 (`.github/workflows/ci.yml`, `tests/repo/hygiene.test.ts`). The operator turns on approval for fork workflows and a ruleset on main (Phase 1 runbook) | mitigated |
| TH-2 | EP-1 | T | A pull request un-rejects a connection by editing the rejected-18 baseline and its pinned hash together | CI compares the design-phase baselines byte for byte with main (`scripts/data/check-append-only.ts`); EV-4 refuses a baseline that lists a connection twice (`src/lib/evidence.ts`) | mitigated |
| TH-3 | EP-1 | T | A pull request reorders or removes connections or published pages, edits design-phase evidence, or renumbers chains | CC-4 and ADR-007, on every pull request and every push to main (`src/lib/append-only.ts`, `.github/workflows/ci.yml`) | mitigated |
| TH-4 | EP-2 | S | A connection is published with evidence that does not state it: a page off the allow-list, a quote naming another milestone, or an edited paraphrase | EV-2 allow-list; EV-5: a quote must name the earlier milestone as a whole word and record the page's SHA-256; design-phase evidence is frozen (`src/lib/evidence.ts`, `src/lib/append-only.ts`). A person reviews every pull request; from Phase 4 the content check fetches the page again | mitigated |
| TH-5 | EP-2 | R | A connection is reinstated or rejected and nobody can say who approved it | Changes reach main only through pull requests the operator merges; a reinstatement must name the approving pull request and carry later, new evidence (`src/lib/schema.ts`, `src/lib/evidence.ts`); the working memory is append-only (`docs/delivery/working-memory.md`) | mitigated |
| TH-6 | EP-1, EP-2 | I | Personal data, a secret or a private design file is committed to the public repository | HYG-1 to HYG-5 and `.gitignore` (`tests/repo/hygiene.test.ts`, `.gitignore`); real `.env` files are never read or copied; the operator turns on secret scanning with push protection (Phase 1 runbook) | mitigated |
| TH-7 | EP-3 | T | A compromised npm package runs code on install or at build time | Exact pins and the lockfile, `npm ci`, install scripts off, a 14-day cooldown, no major versions proposed, and new dependencies only as approved in the plan (`.npmrc`, `package-lock.json`, `.github/dependabot.yml`) | mitigated |
| TH-8 | EP-4 | T | A moved action tag puts other code into CI | Every action pinned to a full commit SHA, checked by WF-3 (`.github/workflows/ci.yml`, `tests/repo/hygiene.test.ts`) | mitigated |
| TH-9 | EP-1 | D | A pull request makes CI run forever or exhaust the runner | A 20-minute job limit, a 120-second limit per control, and a chain search bounded at 4 milestones (`.github/workflows/ci.yml`, `scripts/controls/run.ts`, `src/lib/chains.ts`) | mitigated |
| TH-10 | EP-5 | E | The reference script from the design package runs with the operator's privileges | It runs on the operator's own files only, in a fresh global that holds no object of this process; promise jobs share its 5-second limit; its errors are caught inside the context, so nothing it throws is read outside; once the fixtures exist, a script whose SHA-256 differs from the recorded one is not run (`scripts/data/reference-chains.ts`, SCRIPT-7). node:vm is not a security boundary: a hostile script could still hang the process through a promise that rejects with a crafted object, which is why it is never run on files from elsewhere | mitigated |
| TH-11 | EP-5 | I | A script prints the operator's home folder, which then lands in a log, an issue or the repository | Scripts print paths relative to the repository and error codes only; SCRIPT-3 checks the output and HYG-2 the files (`scripts/data/import-seed.ts`, `tests/scripts/scripts.test.ts`) | mitigated |
| TH-12 | EP-6 | T | The showcase's token file is changed or swapped in transit, and the tokens drift unnoticed | https only, no redirects, a SHA-256 pin over the bytes, a 256 KiB cap and a 15-second timeout; off until a new ADR names the URL (`packages/tokens/check-drift.mjs`, `packages/tokens/drift.json`) | mitigated |
| TH-13 | EP-7 | I | A throwaway copy holds a local secret, or is left behind | The controls copy only what git would commit (`scripts/lib/repo-files.ts`): no ignored file, such as local settings or the session state, and no real `.env` file; the folders are private to the user and removed on exit and at once on an interrupt (`scripts/controls/run.ts`, SCRIPT-6; `tests/lib/sandbox.ts`) | mitigated |
| TH-14 | EP-1 | S | A pull request claims an approval it does not have, such as a reinstatement naming another pull request | The operator merges every change; a reinstatement needs new evidence checked after its rejection (EV-4, `src/lib/evidence.ts`) | mitigated |

## Later phases

Each phase adds its entry points and threats here before it ships:

- **Phase 2, the pages:** the built HTML and the strict Content Security Policy; the URL parameters the pages read (`?chain=`, the selected milestone), including a retired chain number (ADR-007).
- **Phase 3, the hosting:** CloudFront, the response headers and the privacy contact typed at deploy time. Open item: ADR-002's Free plan may not allow custom response headers or access logs (review finding C2); the operator checks AWS's plan page before Phase 3, and a new ADR decides.
- **Phase 4, the content check:** GitHub OIDC to one Bedrock model, and pages fetched from the web as model input. That makes it an AI application: its model inputs become entry points, with threats for prompt injection, sensitive information disclosure, excessive agency and unbounded consumption (SEC-T5).
