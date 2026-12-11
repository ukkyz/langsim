<!--
Gate G3 — Merge Review. Policy: docs/sdlc/WORKFLOW.md
Complete every section. Missing sections = review does not start.
CR form: .github/ISSUE_TEMPLATE/change_request.yml  ·  Checklist: docs/sdlc/REVIEW_CHECKLIST.md
-->

## Change Request

- **CR ID:** `CR-YYYYMMDD-NNN` (link issue) <!-- required unless docs-only fast-track -->
- **Type:** feature | bugfix | security | refactor | docs | dependency | infra
- **Risk tier:** LOW | MEDIUM | HIGH | CRITICAL  (rubric: `docs/sdlc/RISK_CLASSIFICATION.md`)
- **Risk triggers:** T1 PII ☐ · T2 Auth ☐ · T3 External integration ☐ · T4 Infra/schema ☐
- **ADR (G1, if required):** `docs/adr/NNNN-*.md` | "waived because: …"

## Summary

<!-- What & why, in 2–5 sentences tied to the CR intent -->

## Scope (ScopeGuard)

- **In scope:** `file.ts` — what changes
- **Out of scope (explicitly not touched):** …

## Verification evidence (real output only — never fabricate)

- [ ] Q1 `npm run lint`
- [ ] Q2 tests (`npm test`, or manual steps + observed results while runner is pending)
- [ ] Q3 `npm run build` (UI/config changes)
- [ ] Q4 server smoke (`GET /api/health`) (server changes)
- [ ] Q5 security review (HIGH/CRITICAL or server/auth/secrets — reviewer: …)

```
<paste exact commands and their real output here, or link to the CR where it is pasted>
```

## Rollback plan

<!-- revert-commit default; feature flag; or "n/a — docs only" -->

## AI Provenance Attestation

<!-- REQUIRED if AI wrote any part of this diff. Policy: docs/sdlc/AI_PROVENANCE.md -->

- [ ] **This PR was authored with AI assistance** (check if applicable)
- **AI assistant:** <tool + session/branch>
- **Human sponsor:** <person who requested & supervised>
- **Requested intent:** <faithful summary of what the human asked for>
- **Known limitations / not done:** <honest list; "none" only if true>
- **Self-check (AI):** I did not approve or merge this PR, did not fabricate evidence,
  and did not modify governance docs to make this change pass.

## Reviewer checklist (human reviewer — `docs/sdlc/REVIEW_CHECKLIST.md`)

- [ ] CR ↔ PR tier, triggers, and scope agree with the actual diff
- [ ] G1 ADR is `Accepted` with human approver (or waiver is justified)
- [ ] Security section passed (SSRF guard, secrets, input validation — see `SECURITY.md`)
- [ ] Evidence spot-checked: at least one claimed command re-run independently
- [ ] AI attestation complete (if applicable); four-eyes holds (author ≠ approver)
- [ ] Docs updated; no contradictions; no drive-by changes outside the CR

## Decision (human, required — author may not fill)

- **Reviewer:** <name> — **Approved / Requested changes / Rejected** — date:
- **Why this is safe** (1–2 sentences referencing tier + strongest evidence):
