# SDLC Workflow — Stages, Gates, and Quality Gates

Applies to **every** change in this repository, regardless of author (human or AI).
Companion docs: [`RISK_CLASSIFICATION.md`](RISK_CLASSIFICATION.md) ·
[`CHANGE_REQUEST_TEMPLATE.md`](CHANGE_REQUEST_TEMPLATE.md) ·
[`AI_PROVENANCE.md`](AI_PROVENANCE.md) · [`REVIEW_CHECKLIST.md`](REVIEW_CHECKLIST.md)

---

## 1. Lifecycle stages & gates

| Gate | Name | Entry criteria | Required artifacts | Approver (human) |
| --- | --- | --- | --- | --- |
| **G0** | Intake & Risk Classification | Change is requested (feature, bug fix, refactor, security) | CR issue filed via template; risk tier assigned | Requester (self-classification is reviewed at G3) |
| **G1** | Architecture Review | Tier ≥ MEDIUM, **or** change touches `server.ts` security logic, auth, data model, public API, or dependency major versions | ADR (per [`ADR_TEMPLATE.md`](ADR_TEMPLATE.md)) or explicit "no ADR needed" rationale in the CR | Tech lead / architect |
| **G2** | Implementation & Verification | G1 satisfied (or fast-track eligible) | Branch + scoped diff; quality-gate outputs (§3); AI provenance attestation if AI-authored | N/A — AI/human *produces* evidence, cannot approve it |
| **G3** | Merge Review (HITL) | PR opened with complete template | Reviewer passes [`REVIEW_CHECKLIST.md`](REVIEW_CHECKLIST.md); approval comment references the CR | Reviewer ≠ author (four-eyes) |
| **G4** | Release | PR merged to `main` | Changelog/CR closure; build verified on `main`; rollback note | Release owner |

**Hard rules**

- Gates are ordered; a change may not skip forward. Fast-track (§4) only skips **G1**.
- G3 and G4 approvers must be humans. An AI author may never approve any gate, including its own PR.
- Re-opening: any scope change, new finding, or failed review returns the CR to **G0** for
  re-classification (ScopeGuard rule — retroactive escalation, same as the product models).

## 2. RACI (who does what)

| Activity | AI coding assistant | Human author | Human reviewer | Release owner |
| --- | --- | --- | --- | --- |
| Classify risk (G0) | **R** (proposes) | R | **A** (confirms at G3) | I |
| File CR / ADR | **R** | R | A | I |
| Implement & self-verify (G2) | **R** | R | I | I |
| Provide verification evidence | **R** (must be real output) | R | **A** | I |
| Approve merge (G3) | ❌ never | may review *others'* PRs | **A/R** | I |
| Merge / release (G4) | ❌ never | I | I | **A/R** |

R = Responsible, A = Accountable, C = Consulted, I = Informed.
"AI never Accountable" is intentional: accountability stays with humans by design
(see [`AI_PROVENANCE.md`](AI_PROVENANCE.md)).

## 3. Quality gates (verification matrix)

Every applicable gate must pass **before** G3 review is requested. Paste real output into the PR.

| ID | Gate | Command / method | Required when | Status |
| --- | --- | --- | --- | --- |
| Q1 | Type-check | `npm run lint` (`tsc --noEmit`) | Always | ✅ Available |
| Q2 | Unit tests | `npm test` | Always | ⚠️ **Not yet available** — test runner is an open finding (`docs/20261211-arena-review` #9). Until it exists, record *manual* verification steps + outputs in the CR; adding the runner is itself a valid CR |
| Q3 | Production build | `npm run build` | UI, config, or dependency changes | ✅ Available |
| Q4 | Server smoke | `npx tsx server.ts` → `GET /api/health` returns `{"ok":true,...}` | `server.ts` or API changes | ✅ Available |
| Q5 | Security review | Checklist §4 of [`REVIEW_CHECKLIST.md`](REVIEW_CHECKLIST.md) | Changes to `server.ts`, SSRF guard, auth, secrets, `/api/*`, or new dependencies | ✅ Manual |
| Q6 | Lint (ESLint) | `npm run lint` (extended) | Target state; not yet configured | ⚠️ Pending (finding #11) |
| Q7 | Strict TS | `tsc --strict` | Target state; currently passing when enabled | ⚠️ Pending (finding #11) |

**Evidence format:** fenced code block with the exact command and its real output (or a CI link).
Never paraphrase results ("tests pass") without output. Never claim a gate you did not run.

## 4. Fast-track eligibility (LOW risk)

A change qualifies for fast-track (G1 skipped) **only if all** hold:

1. Risk tier **LOW** with **zero** active triggers (see RISK_CLASSIFICATION.md), and
2. Does not touch `server.ts`, auth, secrets, dependencies, or public API, and
3. Is not a security fix (security fixes are always HIGH+ regardless of size).

Fast-track still requires: G0 CR (may be the lightweight form), G2 evidence, G3 human review,
and AI attestation when applicable. Abusing fast-track (mis-classified work found at G3) returns
the CR to G0 and records the mis-classification in the CR thread.

## 5. Definition of Done (DoD)

A change is Done when **all** are true:

- [ ] CR exists, is correctly tiered, and is linked from the PR.
- [ ] G1 satisfied (ADR or documented waiver) when required.
- [ ] All applicable quality gates Q1–Q5 have pasted evidence.
- [ ] AI provenance block filled (if AI-authored) — [`AI_PROVENANCE.md`](AI_PROVENANCE.md).
- [ ] Docs updated: README/AGENTS/docs reflect the behavior change; no doc contradicts the code.
- [ ] Scope matches the CR exactly (no untracked drive-by changes).
- [ ] Reviewer checklist passed; human approval recorded on the PR.
- [ ] Merged by a human; CR closed with the merge SHA.

## 6. Rollback & incident path

- Every CR with runtime impact must state a **rollback plan** (revert commit is the default).
- Defects found after merge: file a new CR of type `bugfix`, tiered per RISK_CLASSIFICATION;
  if it is a security defect, follow [`../SECURITY.md`](../../SECURITY.md) private disclosure first.
- Post-incident: append a "Lessons" section to the CR; if a control failed, update this framework
  in the same CR (governance improves through the same pipeline it enforces).
