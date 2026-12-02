# ADR-008: Use named negative controls instead of a mutation tool, and load-test in Phase 3

**Status:** Accepted
**Date:** 2026-12-02 (America/New_York)
**Decider:** lloydbriantech (the operator): "Waiver ADR", 2026-12-02 (decision D25 in `docs/build/PLAN.md`)

## Context

At the enterprise maturity target, ASCENT's quality review expects two kinds of evidence:
- mutation testing with a mutation tool, with a score report (QA-M1 to QA-M4);
- a load test against the contract's latency and throughput targets (`p95_latency_ms` 500, `peak_rps` 20).

The Phase 1 review (tests lens, Q1 to Q3) found neither.

In Phase 1:
- the code is small: the data rules, the chain builder, the token checks and their scripts;
- there is no server and no page. The site will be static files on CloudFront (ADR-001, ADR-002), so no code of ours answers a request.
- every rule is already broken on purpose by a named negative control (`npm run controls`). Each control is an exact change that must make one named test fail; 59 controls run in about 25 seconds.

A mutation tool (such as Stryker) would add a new dependency tree to review under the supply-chain rule (`docs/build/PLAN.md` section 4), and a run of minutes on every pull request.

## Decision

1. **The named negative-control harness is the project's mutation testing.**
   - It is `scripts/controls/run.ts`, the contract's `mutation` command.
   - Every rule has at least one control.
   - A control counts only when its named test is reported failing. A timeout, a crashed test file or a test that did not run is never counted (CTRL-1).
2. **No mutation tool is added now.**
   - This waiver is reviewed once a year, first on 2027-12-02.
   - It is reviewed sooner when Phase 2 adds code that no rule names, such as the thread's geometry and the board's interactive code. The operator then decides whether to add a tool.
3. **The load test is deferred to Phase 3.**
   - The operator runs it against the deployed site, which is the only place it can measure: CloudFront serves the files.
   - The Phase 3 runbook first checks the flat-rate plan's request allowance.
   - Until then, the contract records this ADR as the reason the load-test evidence is missing.

## Alternatives considered

1. **Add a mutation tool now.** Turned down:
   - its dependencies need a licence and supply-chain review;
   - it runs for minutes on every pull request;
   - it mutates code at random, while the controls break each rule on purpose and name the test that must fail.
2. **No mutation evidence at all.** Turned down: a test that has never failed proves nothing, and the controls are cheap.
3. **Load-test a local server now.** Turned down: it would measure this machine, not CloudFront, which serves the site.

## Consequences

- **Easier:**
  - CI stays fast;
  - no new dependency.
- **Harder:**
  - the controls cover the changes people chose. A line that no rule names is not tested by a control;
  - each new rule needs a control written by hand. A rule without one is a review finding.
- **Shifts:** the yearly review and the Phase 3 load test are operator steps.

## Cost implications

- **Time:**
  - none now;
  - the yearly review takes about an hour;
  - the Phase 3 load test is one runbook step.
- **Complexity:** one harness the project owns (about 200 lines), with its own test (CTRL-1).
- **Future flexibility:** a tool can be added later by a new ADR that supersedes this one.
- **Money:** none now. The Phase 3 load test uses CloudFront requests within the plan's allowance, which the runbook checks before the test runs.
