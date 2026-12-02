# ADR-004: Run a daily content check in GitHub Actions, with Claude Haiku 5.5 on Bedrock through OIDC, rate-limited and secure by design, proposing one rolling PR

**Status:** Accepted
**Date:** 2026-12-01 (America/New_York)
**Decider:** lloydbriantech (the operator), approving the revised build plan (`docs/build/PLAN.md`, decisions D7, D17 and D19: "secure by design and ensure with rate limiting behaviours")

## Context

The hand-off package frames the check:

- **D-35:** a daily run outside 6 to 9 AM Pacific, proposing one rolling PR titled "content update".
- **D-36:** candidates are deduplicated by URL and content hash; a "changed" flag; stale after more than 14 days; never dropped silently.
- **D-37:** websites on the allow-list only; at most 1 request a second per host; robots.txt honoured; at most 20 candidates; a token cap; one run at a time; a timeout; schema-validated output; a Bedrock budget alarm.
- **D-38 and D-39:** Claude Haiku 5.5 on Bedrock, one model only, global cross-region routing, reached with GitHub OIDC and no long-lived key.

**The repository is public.** Its workflows must use least-privilege `permissions:` and never `pull_request_target`. The AWS role may trust only this repository's `main` branch and this workflow.

**GitHub facts that shape the design** (read on 2026-12-01):
- the repository uses GitHub's immutable OIDC subject format, so a trust condition written as `repo:lloydbrian/ai-timeline:ref:refs/heads/main` never matches;
- "Allow GitHub Actions to create pull requests" is off;
- a PR opened with `GITHUB_TOKEN` does not start `pull_request` workflows.

The operator added a requirement on 2026-12-01: secure by design, with rate-limiting behaviours.

## Decision

1. **Triggers.**
   - A schedule at 11:17 UTC: 3:17 AM PST, 4:17 AM PDT.
   - `workflow_dispatch` on `main`, which only people with write access can use: the operator.
2. **Two jobs with separate credentials.**
   - **draft:** `permissions: contents: read, id-token: write`. It assumes the AWS role, fetches pages and drafts candidates. It holds no repository write token.
   - **propose:** `permissions: contents: write, pull-requests: write, actions: write`, using `GITHUB_TOKEN` and no AWS credentials. It re-validates everything, updates the rolling PR, and starts `ci.yml` on the PR branch with `workflow_dispatch`.
   - Actions are pinned to commit SHAs, and `persist-credentials: false` is set.
3. **The AWS side: one CloudFormation stack, `ai-timeline-content-check`.**
   - **The GitHub OIDC provider** is created only if the account has none, and is retained when the stack is deleted.
   - **The role** trusts only this repository, `refs/heads/main`, the workflow `content-check.yml`, and the `schedule` and `workflow_dispatch` events. The subject is customised to include `job_workflow_ref` and `event_name`; that is a `gh api` write the operator runs. Sessions last at most one hour.
   - **The policy** allows invoking only Claude Haiku 5.5 through the global cross-region inference profile. The profile id and the exact IAM resource shapes are verified at the start of Phase 4.
   - **A budget** of $1 a month for Bedrock, alerting at 80%.
4. **Rate limits.** Each has a named test and a negative control.

   | Limit | Value |
   |---|---|
   | Runs in parallel | one; a second run waits in a queue (`concurrency`, never cancelled mid-run) |
   | Runs a day | at most 3 (the scheduled one plus 2 manual); the draft job counts today's runs (read-only) and stops at the cap |
   | Requests per website | at most 1 a second; at most 10 pages a run |
   | Pages per run | at most 150 |
   | Fetch | 15-second timeout; at most 200 KB of text a page; conditional GET; robots.txt honoured |
   | Overloaded websites | on 429 or 503, honour `Retry-After` and back off; after repeated refusals, skip that website for the rest of the run |
   | Candidates per run | at most 20, one model call each |
   | Model retries | at most 2 on throttling, with exponential backoff; retries count against the token cap |
   | Tokens per run | at most 120,000 input and 20,000 output tokens; the run stops cleanly when a cap is reached |
   | Whole job | `timeout-minutes: 20` |
   | Writes to GitHub | at most one PR update and one CI dispatch a run |

5. **Drafting.**
   - The model's answer must match a JSON schema exported from the data schemas (structured output).
   - Effort is low, the model has no tools, and fetched page text is passed in as data, never as instructions.
   - A refusal, or an answer that fails validation, goes to "needs a human".
6. **Validation before proposing:**
   - **CC-1:** the answer matches the schema.
   - **CC-2:** the quote appears verbatim on the fetched page.
   - **CC-3:** every link is https and on the allow-list, including after redirects.
   - **CC-4:** `connections.json` only grows at the end (ADR-003).
   - Every evidence rule EV-1 to EV-8 (ADR-003).
7. **The rolling PR:**
   - unchanged items are deduplicated;
   - a changed source is flagged;
   - an item open more than 14 days is marked stale and kept;
   - markdown and @-mentions in candidate text are neutralised, so nobody is notified.

   Merging approves content; only a deploy (ADR-002) publishes it.
8. **The operator's GitHub settings:**
   - turn on "Allow GitHub Actions to create pull requests";
   - require approval for workflow runs from outside contributors;
   - customise the OIDC subject (runbook R6).

## Alternatives considered

1. **An Anthropic or AWS API key stored as a GitHub secret.** Turned down: a long-lived key behind a public repository's workflows, against D-38.
2. **A regional inference profile instead of global routing.** Turned down by D-39: it costs about 10% more, and global routing spreads capacity.
3. **A scheduled Lambda that opens PRs.** Turned down: it needs a stored GitHub credential in AWS, and moves the check out of the repository's reviewable workflows.
4. **Schedule only, with no manual runs.** Turned down by the operator (D19 approval): the first proof run and recovery after a failed run need an on-demand trigger, kept in check by the daily run cap.
5. **Curating by hand only.** Turned down by D-35: the timeline goes stale without a daily look.

## Consequences

- **Easier:**
  - no stored credential exists to leak; each run gets a one-hour session that can call one model;
  - a fault in the drafting job cannot write to the repository;
  - candidates arrive as one reviewable PR.
- **Harder:**
  - the trust policy depends on GitHub's OIDC subject format and on a setting the operator must keep;
  - the run, fetch and token caps can leave a busy news day for the next run;
  - candidate text is visible in the public PR before the operator approves it.
- **Shifts:**
  - curation work moves from searching to reviewing;
  - spend is bounded by caps and alerted by the budget, not by a hard stop in AWS.

## Cost implications

- **Time:** a few minutes of the operator's review per content PR.
- **Complexity:** two jobs, one stack, a fetcher with per-host limits, a schema-validated model call, and live negative controls in the OIDC runbook: calling another model must give AccessDenied, and another branch must be refused.
- **Future flexibility:** the model can change only by a new ADR, because the role allows one model.
- **Money:** Claude Haiku 5.5 costs $0.10 per million input tokens and $0.50 per million output tokens.
  - At the per-run caps, a run costs at most about $0.022. The daily scheduled runs come to at most about $0.66 a month.
  - Manual runs at the daily maximum could add up to about $1.32 a month. The $1 budget alerts at $0.80, so heavy manual use is flagged.
  - GitHub Actions minutes are free for a public repository.
