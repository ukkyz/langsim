# Pre-Merge Review Checklist (Gate G3)

Used by the **human reviewer** on every PR before approval. Every section must be answerable
from what's in the PR — if an answer is missing, request changes rather than trusting.
AI authors may self-run §4–§5 as a pre-flight, but **only a human marks this checklist passed.**

Checklist source of truth: [`WORKFLOW.md`](WORKFLOW.md) ·
[`RISK_CLASSIFICATION.md`](RISK_CLASSIFICATION.md) · [`AI_PROVENANCE.md`](AI_PROVENANCE.md)

---

## 1. Compliance & scope (ScopeGuard)

- [ ] PR links a CR; CR ID, type, and **risk tier** in the PR match the CR issue.
- [ ] Triggers (T1–T4) in the CR match the actual diff — re-classify if the diff disagrees.
- [ ] Diff touches **only** what the CR lists (in-scope files); out-of-scope lines are justified
      or split into a follow-up CR.
- [ ] Tier floors respected: security/auth/SSRF/secret changes are HIGH+ with Q5 done.
- [ ] G1 satisfied when required: ADR exists, is `Accepted` with a human approver, or a waiver
      rationale is recorded.
- [ ] No governance document was weakened by this PR (docs/ checklist edits need explicit
      justification and a human approver).

## 2. Correctness & design

- [ ] Logic is correct for the stated intent; edge cases handled (empty input, failure paths).
- [ ] State/purity conventions respected: `src/engine/sdlcStateMachine.ts` stays pure
      (no I/O, no DOM); new shared constants have a single source of truth.
- [ ] No debug leftovers: `console.log`, commented-out blocks, TODOs without CR links.
- [ ] Error handling returns JSON (server) and surfaces user-visible failures (UI).

## 3. Security (mandatory for HIGH/CRITICAL; spot-check otherwise)

- [ ] SSRF guard (`isPrivateOrLoopbackHost` in `server.ts`) untouched or improved — bracketed
      IPv6, redirects, and DNS resolution covered if modified (baseline finding #1).
- [ ] No secrets/keys/tokens added; only `.env.example` tracked; no `.env*` committed.
- [ ] New/changed `/api/*` inputs validated (type, length cap, allowlist) with JSON errors.
- [ ] No new outbound calls to unvalidated URLs; proxy targets allowlisted or user-supplied
      with the guard applied.
- [ ] Dependencies: version pinned by range, justified in CR, no known advisories
      (`npm audit` output pasted for dependency CRs).

## 4. Quality gates (evidence must be real, not asserted)

- [ ] Q1 `npm run lint` — output pasted, clean.
- [ ] Q2 tests — output pasted, or explicit manual verification steps + results
      (note: test runner is an open gap; its absence must be disclosed, not hidden).
- [ ] Q3 `npm run build` — pasted (UI/config changes).
- [ ] Q4 server smoke `/api/health` — pasted (server changes).
- [ ] Reviewer **re-ran at least one gate** independently (spot-check, especially for
      AI-authored PRs).

## 5. AI provenance (if the checkbox is set)

- [ ] Attestation block complete: assistant, human sponsor, intent, scope, limitations.
- [ ] Intent statement matches the human sponsor's actual request (ask them if unclear).
- [ ] No fabricated evidence: spot-checked at least one claimed command output.
- [ ] Reviewer (not the author) is the one approving — four-eyes holds;
      author has not self-approved or merged.

## 6. Documentation & release readiness

- [ ] User-facing behavior change → README/`docs/` updated; no doc contradicts the code.
- [ ] CR updated with final evidence + linked to PR; rollback plan still valid.
- [ ] Follow-ups (if any) filed as separate CRs, not buried in this diff.
- [ ] Merge method noted; CR will be closed with the merge SHA.

## 7. Decision

- [ ] **Approved** — all applicable boxes checked; approval comment references the CR ID.
- [ ] **Requested changes** — list which sections failed and what evidence is missing.
- [ ] **Rejected** — rationale recorded on the CR (this happens; it's a working control).

> **Reviewer note:** an approving comment should say *why* the change is safe — one or two
> sentences referencing the risk tier and the strongest piece of evidence. "LGTM" alone is
> not an approval under this framework.
