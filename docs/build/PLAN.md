# Build plan: W5 to W8

Approved by the operator on 2026-12-01, with the answers to decisions D0 to D20 below; later decisions (D21 onward) are added to section 9 as the operator makes them. The design package it was planned from is kept in the gitignored `tmp/handoff-lloydbriantech-cloud/` and is never committed. Its `06-DESIGN-ADDENDUM.md` governs all UI work.

## 1. Scope

| Workstream | Phase | What it delivers |
|---|---|---|
| W5 Repository and data | 1 | Contract, `CLAUDE.md`, licence, ADR-001 to ADR-005, scaffold, data and schemas, the evidence rule, the chain builder, tokens, the drift checker (off), the placeholder check |
| W6 The app | 2 | The site to the approved screenshots: four views, Lineage panel, Story, palette, Focus, tooltip, the thread, 404, privacy |
| W7 Hosting | 3 | The `ai-timeline-site` stack, deploy scripts, the daily post-flight, runbooks and manuals |
| W8 Daily content check | 4 | The `ai-timeline-content-check` stack, the workflow, fetcher, drafting, validation, the rolling PR |

Each phase starts only on the operator's "Proceed with Phase N". Each is one pass of ASCENT's delivery loop:
1. Audited edits.
2. A named negative control for each rule.
3. Exact gate totals.
4. Independent reviews in parallel, checked by the finding verifier.
5. An acceptance record.
6. A hand-off package in `tmp/<phase>/`: patch, SHA-256 manifest, commit message, PR body, runbook.

**Phase 1 order:** the governance files and ADR drafts first; the operator accepts the ADRs before any build file is written.

**Phase 2 order:**
1. The CSP spike (ADR-001).
2. Measure the reference pages for parity.
3. Shell, tokens, band and thread.
4. The four views.
5. Panels, Story, palette, tooltip and Focus.
6. The 404 and privacy pages.
7. Parity sign-off.

## 2. Order of truth for the look

From `06-DESIGN-ADDENDUM.md` §1, highest first:
1. `02-DECISIONS.md`.
2. The approved screenshots (`reference/screens/`).
3. `03-DESIGN-SPEC.md` and `reference/design/tokens.css`.
4. The reference pages, `lineage-hero.js` and `theme.js`.
5. The prototype, for behaviour only.
6. The mocks, kept for history.

Any deviation from the screenshots is a question for the operator. The approved deviations are D10 to D15 and D21 (section 9).

## 3. Repository layout

```
.ascent/contract.yml           the only contract (D3)
.github/                       dependabot.yml
.github/workflows/             ci.yml · content-check.yml (Phase 4) · postflight.yml (Phase 3)
CLAUDE.md README.md SECURITY.md LICENSE LICENSE-MIT LICENSE-APACHE .nvmrc .gitattributes .env.example package.json astro.config.mjs
playwright.config.ts           (Phase 2)
data/                          milestones · connections (seed order, append-only) · taxonomy (+ defaultChain) · sources · published-ids
data/generated/                chains.json (append-only numbers, ADR-007) · figures.json · release.json (the hub's data release)
packages/tokens/               tokens.css (--lbt-* values) · family.css (shared rules) · app colours · pairs.tsv · drift.json · check-drift.mjs
public/                        theme-init.js · favicon.svg · robots.txt · -/health (written at build)
src/pages/                     index (Swimlane) · year-by-year/ · catalog/ · lineage/ · m/[slug] · privacy/ · 404
src/components/                Shell, Breadcrumb, ThemeButton, Band, FiguresLine, Caption, NewLately, Toolbar, Filters,
                               StoryBar, Palette, Tooltip, LineagePanel, Footer (.astro) · Board.svelte
src/client/                    lineage-hero.ts · board.ts · theme.ts
src/lib/                       schema · integrity · evidence · append-only · chains · figures · dates · contrast · pairs · tokens
                               slug · placeholders · geometry (Phase 2)
scripts/                       gate.ts · lib/ · data/ · check/ · controls/ · deploy/ (Phase 3) · parity/ (Phase 2) · serve.mjs (Phase 2)
infra/                         (Phase 3 and 4) site.yaml · oidc.yaml · headers.json · edge/ · params/ · tags.json
tests/                         unit · data · tokens · scripts · repo · fixtures · lib; infra (Phase 3) · check (Phase 4) · e2e and parity (Phase 2)
docs/                          decisions/ · delivery/ · build/ · security/ · data-contract.md · GLOSSARY.md;
                               runbooks/ · operations/ · RELEASES.md (Phase 3)
```

## 4. Versions

These are exact pins:
- Node 22.23.5 (`.nvmrc`, used by CI; `engines` requires 22.18 or later);
- astro 7.4.11 and @astrojs/check 0.9.12;
- TypeScript 6.0.3 (D5);
- zod 4.6.7 and yaml 2.9.1;
- @types/node 22.20.5 (MIT; D22), with undici-types 6.21.0 (MIT);
- Phase 2, installed when it starts: @playwright/test 1.65.0 and @axe-core/playwright 4.14.0 (MPL-2.0, a test tool only);
- Phase 2, installed when it starts: @fontsource Newsreader, Inter and IBM Plex Mono 5.3.0 (OFL-1.1).

Approved for later phases (D17), each pinned to the newest release at least 14 days old when its phase starts:
- Phase 2: svelte, @astrojs/svelte, svelte-check;
- Phase 4: @anthropic-ai/sdk and @anthropic-ai/bedrock-sdk.

cfn-lint and ShellCheck are pinned in Phase 3. GitHub Actions are pinned to commit SHAs.

## 5. Data model and the evidence rule

See ADR-003 for the decision. In short:

```
Milestone   slug (fixed at first publish) · name · aliases[] · category · org · date {year, month?} · type
            description (≤140) · url (https, allowed host) · link {status: verified|manual-check, checked}
Connection  id "<source>--<target>" · source · target · relationship (10 kinds) · status: verified|rejected
            evidence {url, note, quote?, pageSha256?, checked, method: design-phase|content-check|manual} · reinstated?
chains.json {schemaVersion, from: sha256(the milestones' slugs, names and years, and the verified connections), order,
             chains: [{index, status: live, nodes[3–4], edges[ids], ctx[[nodeIndex, direction, connectionId]], years}
                      | {index, status: retired, nodes[3–4]}]}            numbers are append-only (ADR-007)
figures.json {milestones, categories, organizations, sourcedConnections, updated, line}
release.json {milestones [{slug, name, year}], connections [verified only: {id, source, target, relationship}]}
```

| Rule | What it enforces | Named test |
|---|---|---|
Test paths are under `tests/`; `data` is `tests/data/data.test.ts`, `unit/evidence` is `tests/unit/evidence.test.ts`.

| Rule | What it enforces | Named test |
|---|---|---|
| EV-1 | Only verified connections reach any page, the thread, the chains or the data release | `unit/evidence › EV-1 release`, `data › EV-1 live release`, `unit/chains › T1` |
| EV-2 | Each verified connection has an https link on an allowed host, a note and a check date not in the future | `unit/evidence › EV-2`, `data › EV-2 live data` |
| EV-3 | Both milestones exist; the source is not later than the target; no self-links, duplicates or two-way pairs | `unit/evidence › EV-3`, `data › EV-3 live data` |
| EV-4 | The 18 rejected connections stay rejected unless reinstated with new, later evidence | `unit/evidence › EV-4`, `data › EV-4 live data` |
| EV-5 | A new or changed connection has a verbatim quote naming the earlier milestone, the page's SHA-256, and a method other than design-phase | `unit/evidence › EV-5`, `data › EV-5 live data` |
| EV-6 | Chain and background-thread ids are verified; `defaultChain` is a live chain; the file matches the builder | `unit/evidence › EV-6`, `data › EV-6 live chains`, `data › T12 generated` |
| EV-7 | Every thread, panel row, "Source ↗" link and thread path on a built page is verified | `e2e/lineage › EV-7` (Phase 2) |
| EV-8 | The figures line is computed from the data | `unit/evidence › EV-8 rule`, `data › EV-8 live figures` |
| CC-1 to CC-3 | The model's answer matches the schema; the quote is on the page; links are https and allowed after redirects | `check/validate › CC-n` (Phase 4) |
| CC-4 | Connections, published ids and chain numbers only grow at the end; design-phase records do not change | `unit/integrity › CC-4`, `scripts › SCRIPT-5`, and in CI against `main` |

## 6. The lineage thread (contract T1 to T12)

The thread is ported from `reference/design/lineage-hero.js` with identical behaviour. Chains are built at build time (`src/lib/chains`); the client (`src/client/lineage-hero.ts`) only picks and draws.

| Rule | Test |
|---|---|
| T1 verified connections only | `unit/chains › T1`, plus `› T1 rejected`: rejected-only data yields 0 chains, and a rejected connection that would complete a chain or a branch is never followed, and a build from rejected-only data fails |
| T2 3 to 4 milestones, forward in time, at least 3 years | `› T2`, plus a golden test: the reference's 44 chains in its order, with no. 38 as the default |
| T3 at most 5 background branches | `› T3` and EV-6 |
| T4 a random chain per load; "Another path" always differs | `e2e/design-check › T4a`, `› T4b` |
| T5 the caption is exactly the drawn chain (`aria-live`) | `› T5` |
| T6 "Trace it" goes to `/m/<slug-of-last>/` | `› T6` |
| T7 the reference geometry | `unit/geometry › T7` |
| T8 the 1.6 s draw-in, off under reduced motion | `› T8` |
| T9 text at most 60%, graph at most 38%, no overlap at 1440 and 1024 px; 22% opacity below 900 px | `› T9` |
| T10 without JavaScript, the default chain shows and "Another path" is hidden | `e2e/nojs › T10` |
| T11 the SVG is `aria-hidden` | `› T11` and axe |
| T12 chains built at build time, numbered append-only (ADR-007) | `data › T12 generated`, `unit/chains › T12 input`, `› T12 numbers`, `data › T2 live` |

## 7. Tests per workstream

**W5:**
- counts 197 / 15 / 95 / 107 / 18;
- schemas;
- slugs unique and never removed;
- the golden chain list;
- the tokens equal the reference (36 values);
- contrast of every pair in `pairs.tsv`, in both themes, including all 15 cards and lane labels;
- generated CSS matches its generator;
- the drift checker fails on a changed value and reports UNMEASURED while off;
- the placeholder check;
- repository hygiene, each rule with a control: no account-id-shaped numbers, email addresses or home paths; nothing from `tmp/`; no workbook file; no `pull_request_target`; `permissions:` in every workflow; actions pinned to SHAs; no secret other than `GITHUB_TOKEN`.

**W6:**
- **The design-check port (D8).** 22 checks: the 15 thread checks on `/`, `/year-by-year/`, `/catalog/`, `/lineage/` and `/m/gpt-3/`; "no script errors in any state"; and 6 contrast checks (AI Knowledge, 404 and privacy, in both themes). All run in Chromium, Firefox and WebKit.
- **Wider contrast:** every view and state, including lane labels.
- **The prototype's behaviour checks,** minus overlaps.
- **CSP:** no violations under the production headers.
- **Without JavaScript:** every page reads.
- **axe** on every page.
- **No page-level overflow** at 320, 390, 768, 1024 and 1440 px.
- **Size budgets:** board JavaScript at most 70 KB, data at most 30 KB, HTML at most 40 KB a page, all gzipped.
- **No "workbook"** anywhere.
- **Visual parity (D9)** for the 24 approved states. CI gates on each key element's position, size, font and colours against measurements of the reference pages. The reference is served locally with the same self-hosted fonts and no outside requests, and the SHA-256 of each reference file is recorded. The side-by-side images go to `tmp/parity/` for the operator's sign-off.

**W7:**
- cfn-lint;
- template tests: the bucket is private, versioned and retained; access only through CloudFront; TLS 1.2; the only alias is `ai.`; 403 and 404 serve `/404.html` with status 404; the CSP equals `headers.json`; no hosted zone in the stack; the 5xx alarm; tags; the plan subscription;
- tests for the CloudFront Function;
- the scripts meet the mature-script standard (bash 3.2 and Linux), with refusal controls.

**W8:**
- new, duplicate, changed and stale at 15 days (not 14);
- an off-list host; a missing quote; a page that tries prompt injection; a model refusal; robots.txt;
- every rate limit in ADR-004, with a fake clock;
- the drafting and proposing jobs keep their credentials separate;
- the one-model policy and the limited trust policy.

## 8. Runbooks

Every step is labelled **C** (Claude, read-only) or **O** (operator). Each step is a command block, then **Expect**, then **Stop if**. Destructive steps are flagged ⚠. Values are read with `read -r` or `read -rs`.

- **R1 to R4 (one git runbook per phase).** The pre-flight checks the branch, HEAD, the exact file list, the manifest, and that no `.env` or `tmp/` file is staged. Then the operator creates the branch, stages the named paths, commits, pushes, and opens and merges the PR. A post-flight and a revert-based rollback follow.
- **R5 (deploy).**
  1. Pre-flight: the account guard; the zone's name, name servers, CAA and MX records; `read -r PRIVACY_CONTACT`; a production build; the placeholder check.
  2. ⚠ The change set, reviewed, then executed.
  3. ⚠ `s3 sync` as a dry run, checked, then run.
  4. A cache invalidation, and the `/-/health` stamp proof in the same step.
  5. Post-flight, and a row in the release log.
  6. Rollback. **Never roll back** the hosted zone, the mail setup, the certificate validation record, the OIDC provider, the plan subscription or the log data.
- **R6 (OIDC).**
  1. Read-only checks: providers and inference profiles.
  2. ⚠ Customise the OIDC subject (`gh api -X PUT`).
  3. Turn on "Allow GitHub Actions to create pull requests".
  4. ⚠ The stack, through a change set.
  5. The first run.
  6. Live negative controls: AccessDenied for another model, and a refused branch.
- **R7 (content PR review).** Refuse a PR that reorders connections. Merging approves content; only a deploy publishes it.

## 9. Decisions (from 2026-12-01)

| # | Decision | Answer |
|---|---|---|
| D0 | Stray browser log at the repository root | Moved to `tmp/`; `.playwright-mcp/` ignored |
| D1 | Phases 1 to 4 = W5 to W8; acceptor `lloydbrian` | Yes |
| D2 | Licence (O5) | MIT OR Apache-2.0 for code and data (ADR-001) |
| D3 | Contract file | Only `.ascent/contract.yml` |
| D4 | Svelte under the strict CSP | A: build-time render plus a bundled hydration script; spike first (ADR-001) |
| D5 | TypeScript | 6.0.3 |
| D6 | Seed evidence | Published as design-phase; quotes backfilled (ADR-003) |
| D7 | Allow-list | Card plus evidence hosts, 109 (ADR-003) |
| D8 | Design-check scope | The 22 checks for this repository's pages |
| D9 | Visual parity | Geometry and style gate, plus the operator's side-by-side sign-off |
| D10 | Tooltip-and-focus target | Captured from the reference for approval; also opens on keyboard focus and closes with Esc |
| D11 | Lane-label contrast | Darken that one label's background to 4.5:1 (ADR-005) |
| D12 | `?chain=` parameter | Whole numbers 0 and above only; otherwise random |
| D13 | Theme without JavaScript | Default in the HTML; button hidden until the script runs |
| D14 | "New lately" order | A year-only date sorts after the dated milestones of its year |
| D15 | 404 and privacy theme | Dark, like the rest of the site |
| D16 | Privacy contact | Supplied at deploy, never committed (ADR-002) |
| D17 | New dependencies | Approved |
| D18 | Log retention (O4) | 90 days |
| D19 | OIDC and GitHub settings | Approved, "secure by design and ensure with rate limiting behaviours" (ADR-004) |
| D20 | Drift-check source | The showcase's public token file, compared by SHA-256 (ADR-005) |
| D21 | Four more contrast failures in the approved design | Lane-label count and card date at full strength; badges at 64%; Influence cards at 65%; the Story bar takes the other theme's amber (ADR-006) |
| D22 | Type-check scripts and tests | Add @types/node 22.20.5 |
| D23 | Chain numbers when the data changes (2026-12-02) | Append-only: the 44 design chains keep their numbers; a lost chain is retired and its number never reused (ADR-007) |
| D24 | Threat model (2026-12-02) | Written now for the Phase 1 surfaces (`docs/security/THREAT-MODEL.md`), extended each phase |
| D25 | Mutation tool and load test (2026-12-02) | The named negative controls stand in for a mutation tool, reviewed yearly; the load test runs in Phase 3 (ADR-008) |
| D26 | Contract sections (2026-12-02) | Add security, quality, docs and decision-constraint sections; correct the inaccurate lines |

## 10. Acceptance criteria

**W5:**
- 5.1 The counts are exact and every file matches its schema.
- 5.2 The EV-2 control is seen failing.
- 5.3 The 18 rejected connections stay rejected.
- 5.4 `chains.json` equals the reference's 44 chains in its order, with connection ids; no. 38 is the default.
- 5.5 The figures are computed from the data.
- 5.6 The tokens equal the reference and pass contrast.
- 5.7 The drift checker fails on a changed value and reports UNMEASURED while off.
- 5.8 The hygiene tests pass, and the licence files are present.
- 5.9 ADR-001 to ADR-008 are accepted by the operator.

**W6:**
- 6.1 The 22 design checks pass on every view in three engines, and the T1 negative control is seen failing.
- 6.2 T1 to T12 each have a named test.
- 6.3 All 24 states pass the parity gate, and the operator has signed off the images.
- 6.4 All 197 `/m/` pages exist, show that milestone selected, and are linked.
- 6.5 No CSP violations.
- 6.6 Without JavaScript, every page reads and the default chain shows.
- 6.7 axe is clean, and text contrast is at least 4.5:1 in every view and state.
- 6.8 No page overflow at the five widths.
- 6.9 Theme: dark by default, `lbt-theme` persists, the label shows the other theme, and a storage failure is harmless.
- 6.10 The shell, footer, 404 and privacy pages match their screenshots, and "workbook" appears nowhere.
- 6.11 A production build fails while any placeholder remains.
- 6.12 The prototype's behaviour checks pass.
- 6.13 The size budgets hold.

**W7:**
- 7.1 cfn-lint and the template tests pass, with controls.
- 7.2 The CloudFront Function tests pass.
- 7.3 The scripts meet the mature-script standard.
- 7.4 The runbook has a pre-flight, change-set review, dry run → check → run, proof by artifact, post-flight and rollback.
- 7.5 The post-flight workflow opens an issue when a check fails.

**W8:**
- 8.1 to 8.6 New, duplicate, changed, stale at 15 days, an off-list host refused, a reply without a quote refused.
- 8.7 One model only: shown by a template test and a live AccessDenied.
- 8.8 The trust policy is limited: shown by a template test and a live refusal.
- 8.9 The rate limits hold.
- 8.10 The jobs keep their credentials separate.
- 8.11 Refusals, robots.txt and overloaded hosts are handled.
- 8.12 The budget alert exists.
- 8.13 A content PR that reorders connections is refused.
