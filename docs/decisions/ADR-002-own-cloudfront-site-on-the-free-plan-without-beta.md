# ADR-002: Host the site on its own CloudFront distribution on the Free flat-rate plan, with no beta environment, deployed by the operator

**Status:** Accepted
**Date:** 2026-12-01 (America/New_York)
**Decider:** lloydbriantech (the operator), approving the revised build plan (`docs/build/PLAN.md`, decisions D16 and D18)

## Context

The site is static files (ADR-001). The hand-off package fixes the frame:

- **D-04 and D-06:** the site lives at `ai.lloydbriantech.cloud`, on the third of the account's CloudFront Free flat-rate plans.
- **D-08:** there is no beta environment.
- **The family's patterns, from the showcase:**
  - every resource carries the same tags, so one budget and the planned observability console see it (showcase ADR-005);
  - the hosted zone and mail are made by hand outside the stacks, and a deploy pre-flight checks the zone's name, name servers, CAA and MX records (showcase ADR-006);
  - logs go to CloudWatch Logs with a retention period.
- **Open item O4** asks how long access logs are kept.
- **The privacy page names a contact** that the design says is "configured outside the repositories". This repository is public, and the operator's rules keep email addresses out of files.

## Decision

1. **One CloudFormation stack, `ai-timeline-site`, in us-east-1:**
   - a private, versioned S3 bucket, reachable only through CloudFront origin access control;
   - a CloudFront distribution: TLS 1.2 (2021 policy) at minimum, the alias `ai.lloydbriantech.cloud`, 403 and 404 served as `/404.html` with status 404, and a CloudFront Function that maps folder URLs to `index.html`;
   - a response headers policy: HSTS, the Content Security Policy, `X-Frame-Options: DENY`, `nosniff`, a referrer policy and a permissions policy. The values come from `infra/headers.json`, the single source the local test server also uses;
   - the Free flat-rate plan subscription. The resource type and cfn-lint support are checked at the start of Phase 3;
   - an ACM certificate, DNS-validated, and Route 53 A and AAAA alias records in the existing hosted zone. The zone itself stays outside the stack;
   - CloudFront standard logs (v2) delivered to CloudWatch Logs, kept **90 days** (O4, D18);
   - a five-minute 5xx alarm that notifies an SNS email subscription. The address is typed at deploy time and kept by CloudFormation (NoEcho);
   - tags: `Project=lloydbriantech-showcase-web`, `ManagedBy=cloudformation`, `Component=ai-timeline`, `Environment=prod`, `ProjectBudget=false`, and `DataClassification=personal` on the log group.
2. **The operator deploys from a runbook; CI holds no deploy role.** The runbook (`docs/runbooks/deploy.md`):
   1. a pre-flight that checks the account guard and the zone's name, name servers, CAA and MX records;
   2. a change set, reviewed, then executed;
   3. `aws s3 sync` as a dry run, checked, then run;
   4. a cache invalidation;
   5. proof by artifact in the same step: `/-/health` must name the deployed commit;
   6. a post-flight, and a row in `docs/RELEASES.md`.
3. **No beta environment.** The risk is carried by three things:
   - browser tests in three engines under the exact production headers (`scripts/serve.mjs` reads `infra/headers.json`);
   - a rollback runbook: rebuild the previous tag and publish;
   - a daily read-only post-flight workflow that opens an issue when a check fails.
4. **The privacy contact is never committed** (D16).
   - The operator supplies it at deploy time (`read -r PRIVACY_CONTACT`), and the production build writes it into the privacy page.
   - CI builds keep the `[CONTACT]` placeholder.
   - A release check fails a production build while any `[DRAFT]`, `[ADDRESS]`, `[RETENTION]`, `[CONTACT]` or `[DATE]` placeholder remains.
5. **Waivers of enterprise maturity**, recorded in `.ascent/contract.yml` with a review date of 2027-06-01:
   - no beta environment;
   - the hosted zone is not in IaC.

## Alternatives considered

1. **Add `ai.` as another alias on the front door's distribution.** Turned down: it couples two repositories' deploys and cache invalidations, and forces one security policy on both sites.
2. **Pay-as-you-go CloudFront pricing.** Turned down: the bill is open-ended, and the Free plan already includes the protections the family uses.
3. **A beta stack for rehearsals.** Turned down by the operator (D-08): a site of static files with production-header browser tests and a fast rollback does not justify a second stack and its upkeep.
4. **Deploy from CI with an AWS role.** Turned down: it puts a standing deploy credential behind a public repository's workflows, and the operator boundary keeps deploys with the operator.
5. **Commit the privacy contact with an address-allowlist test, as the showcase does.** Turned down by the operator (D16): keeping the address out of the public repository is stricter, and the design says the contact is configured outside the repositories.

## Consequences

- **Easier:**
  - the site deploys and invalidates on its own, without touching the hub;
  - hosting costs nothing under the plan;
  - every deploy is proven by the build stamp it serves.
- **Harder:**
  - there is no rehearsal environment, so a deploy is verified on production immediately;
  - all three Free plans on the account are now in use;
  - a production build needs the operator's contact value, so CI cannot produce a releasable build by itself.
- **Shifts:**
  - deploy safety moves into the runbook: the change-set review, the dry run, the stamp check and the post-flight;
  - visitors' IP addresses in the logs make the log group personal data, kept 90 days.

## Cost implications

- **Time:** the operator runs each deploy by hand from the runbook; the post-flight runs daily without them.
- **Complexity:** one stack, one CloudFront Function, one headers file shared with the test server, and two waivers to review by 2027-06-01.
- **Future flexibility:** a beta stack can be added later from the same template with a second parameter file; that would close the waiver.
- **Money:** no charge for hosting under the Free plan. CloudWatch Logs ingestion and storage for 90 days are small, and the Project tag counts them in the family's budget. Route 53 queries for the alias records are free.
