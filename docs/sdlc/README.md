# Enterprise SDLC Governance Framework

This directory is the **compliance backbone** of the repository: the rules, templates, and evidence
requirements that every change — human- or AI-authored — must satisfy before it reaches `main`.

The framework deliberately mirrors the governance the application itself simulates
(risk triage → HITL gates → scoped implementation → verification → change request → release),
so the repo practices what the product preaches.

## Documents

| # | Document | Purpose | Used at |
| --- | --- | --- | --- |
| 1 | [`WORKFLOW.md`](WORKFLOW.md) | Lifecycle stages, gates G0–G4, RACI, quality gates, Definition of Done | Every change |
| 2 | [`RISK_CLASSIFICATION.md`](RISK_CLASSIFICATION.md) | Four risk triggers → risk tier → required gates & approvers | CR intake (G0) |
| 3 | [`CHANGE_REQUEST_TEMPLATE.md`](CHANGE_REQUEST_TEMPLATE.md) | The CR record: scope, risk, evidence, approvals | G0 / PR |
| 4 | [`ADR_TEMPLATE.md`](ADR_TEMPLATE.md) | Architecture Decision Records (`docs/adr/NNNN-*.md`) | G1 (arch review) |
| 5 | [`AI_PROVENANCE.md`](AI_PROVENANCE.md) | Attestation policy for AI-authored changes | G2 / PR |
| 6 | [`REVIEW_CHECKLIST.md`](REVIEW_CHECKLIST.md) | Reviewer's pre-merge checklist (compliance, scope, security, quality) | G3 |

Supporting documents outside this directory:

- [`AGENTS.md`](../../AGENTS.md) — hard rules for AI coding assistants (start here if you are an agent).
- [`SECURITY.md`](../../SECURITY.md) — vulnerability reporting & secure-coding standards.
- [`CONTRIBUTING.md`](../../CONTRIBUTING.md) — human quick-start.
- [`.github/PULL_REQUEST_TEMPLATE.md`](../../.github/PULL_REQUEST_TEMPLATE.md) — enforced PR format.
- [`.github/ISSUE_TEMPLATE/change_request.yml`](../../.github/ISSUE_TEMPLATE/change_request.yml) — CR intake form.
- [`docs/adr/`](../../docs/adr/README.md) — Architecture Decision Records index.
- [`docs/20261211-arena-review/`](../../docs/20261211-arena-review/README.md) — baseline audit with open findings.

## The gate model at a glance

```
 G0 Intake & Risk        G1 Architecture       G2 Implementation      G3 Merge Review        G4 Release
 CR filed + tiered   →   (MEDIUM+: ADR +   →   AI/human codes on  →   Human reviewer runs  →  Human release
 classified              human sign-off)        branch, attests        checklist, approves     authority merges
                                                  evidence              & merges                & deploys
        ▲                                          ▲                        ▲
        └──────── scope drift / new findings ──────┴── file a NEW CR ───────┘
```

- **LOW risk, zero triggers:** fast-track — G1 skipped (like the app's Fast-Track path), but G2
  evidence, G3 human review, and PR attestation are **always** required.
- **AI-authored changes:** additionally require the provenance attestation (doc 5). AI never acts
  as approver at any gate (RACI in `WORKFLOW.md`).

## Evidence principle

> **No evidence, no merge.** Every gate produces a durable artifact: a CR issue, an ADR, a CI run,
> pasted command output, a signed approval comment. If it isn't recorded, it didn't happen.
