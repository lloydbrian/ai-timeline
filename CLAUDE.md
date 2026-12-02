# ai-timeline: instructions for Claude Code

The AI Timeline, served at `ai.lloydbriantech.cloud`. **This repository is public: everything committed is visible to anyone.**

These rules add to the operator's global instructions. Where the two differ, follow the stricter one.

## Where things are

- **The plan and its decisions:** `docs/build/PLAN.md` (D0 to D20, phases, acceptance criteria).
- **Decisions:** `docs/decisions/` (index: `INDEX.md`). An accepted ADR's body never changes.
- **The project contract:** `.ascent/contract.yml`, the only one.
- **Working memory** (append-only): `docs/delivery/working-memory.md`. The session state (`docs/delivery/session-state.md`) is never committed.
- **The design package** is in `tmp/handoff-lloydbriantech-cloud/`. It is gitignored and never committed. Its `06-DESIGN-ADDENDUM.md` sets the order of truth for every UI decision: decisions, then the approved screenshots, then the spec and tokens, then the reference pages, then the prototype (behaviour only).

## Rules that never relax here

1. **Operator boundary.** Never run git writes, `gh` writes, merges, tags, releases, deploys or AWS writes. Read-only `git` and `gh` are fine. Every write goes into a runbook for the operator, with steps labelled C (Claude, read-only) or O (operator).
2. **Phase gates.** A phase starts only on the operator's "Proceed with Phase N". Within Phase 1, the ADRs are accepted before any build file is written.
3. **Public repository.**
   - Never commit secrets, the workbook, files from `tmp/`, reference screenshots, session state or personal data: account ids, email addresses, home paths, device identifiers.
   - The privacy contact and the alert address are typed at deploy time and never committed (ADR-002).
4. **The evidence rule** (ADR-003).
   - A connection is published only with a fetched page that explicitly states the relationship.
   - The 18 rejected connections stay rejected unless new evidence is found and the operator approves it.
   - `connections.json` is only appended to; never reorder it.
5. **The approved design governs the look** (ADR-001). Any deviation from the screenshots is a question for the operator, never a silent change. Show the operator every draft page visually, as screenshots in both themes and a local preview, before asking for approval.
6. **The strict Content Security Policy.** No inline `<script>`, no `<style>` blocks and no `style` attributes in built pages. No `client:*` Astro directives. JSON data blocks (`<script type="application/json">`) are allowed, because the browser never runs them.
7. **CI workflows** use least-privilege `permissions:`, actions pinned to commit SHAs, and never `pull_request_target`. The content check's AWS role trusts only this repository's `main` branch and `content-check.yml` (ADR-004).
8. **Dependencies** are added only as approved in `docs/build/PLAN.md` §4: exact pins, licences compatible with MIT OR Apache-2.0, and the newest release at least 14 days old.

## How work is done

- **ASCENT's delivery loop:**
  - audited edits;
  - a named negative control for every rule (`npm run controls`);
  - exact gate totals (`npm run gate`);
  - independent review checked by the finding verifier;
  - an acceptance record in `docs/delivery/acceptance/`, signed only by the operator;
  - a hand-off package in `tmp/<name>/`: patch, SHA-256 manifest, commit message, PR body, runbook.
- **Scripts:**
  - `--help`; a dry run by default; `--apply` to act;
  - ShellCheck clean;
  - compatible with macOS bash 3.2, and tested on both macOS and Linux.
- **Tests** assert what the code produces, never what the docs claim.
