# Security

## Reporting a vulnerability

Please report a vulnerability privately, through this repository's **Security** tab on GitHub: choose **Report a vulnerability**. Do not open a public issue for it.

You will get an answer within seven days. Please give the affected page or file, what an attacker could do, and the steps to reproduce it.

## What is in scope

- The site at `ai.lloydbriantech.cloud`: a static site with no accounts, no forms and no cookies.
- This repository's code, data and CI workflows.
- The daily content check (from Phase 4): a scheduled GitHub Actions workflow that reaches one AI model on AWS Bedrock through short-lived OIDC credentials. No long-lived key is stored anywhere.

## How the repository protects itself

- CI workflows have read-only permissions, pin every action to a commit SHA, read no secrets, pass values to scripts only through `env:`, and never use the privileged pull-request trigger.
- Every change to the data is compared with the version before it: connections, published pages and chain numbers are only appended to, and the design phase's records never change.
- Dependencies are pinned to exact versions, installed without install scripts, and updated only after a release is at least 14 days old.
- The tests reject email addresses, home paths, account-id-shaped numbers and credential patterns in any committed file.
- The threat model is [docs/security/THREAT-MODEL.md](docs/security/THREAT-MODEL.md); it grows with each phase.
