# Change Request (CR) Template

File CRs as GitHub issues using the form `.github/ISSUE_TEMPLATE/change_request.yml`
(or paste this template into an issue manually). ID convention: **`CR-YYYYMMDD-NNN`**
(e.g. `CR-20261211-001`). The PR must reference the CR; the CR must reference the PR.

Copy the block below into the issue body.

---

```markdown
## CR Header

- **CR ID:** CR-YYYYMMDD-NNN
- **Title:** <imperative summary, e.g. "Fix SSRF guard bypass for IPv6 literals">
- **Type:** feature | bugfix | security | refactor | docs | dependency | infra
- **Requested by:** <human or "AI coding assistant on behalf of <human>">
- **Date raised:** YYYY-MM-DD

## G0 — Risk classification
<!-- Rubric: docs/sdlc/RISK_CLASSIFICATION.md -->

- **Risk triggers:** T1 PII ☐ · T2 Auth ☐ · T3 External integration ☐ · T4 Infra/schema ☐
- **Change type:** NEW_APP | ENHANCEMENT | BUG_FIX | EMERGENCY_HOTFIX
- **Risk tier:** LOW | MEDIUM | HIGH | CRITICAL   (tier floors apply: security/auth = HIGH+)
- **Fast-track eligible:** yes/no (LOW + zero triggers + not server/auth/deps)
- **Rationale:** <1–3 sentences tying the tier to the triggers>

## G1 — Architecture review (tier ≥ MEDIUM, or server/auth/API/dep changes)

- **ADR required:** yes/no — link `docs/adr/NNNN-*.md` or write "waived, because: <rationale>"
- **Design notes:** <approach, alternatives considered, why this one>
- **Compatibility / migration:** <backward compatibility, data migration, or "none">
- **Human architecture sign-off (required for CRITICAL):** <name / date>

## G2 — Scope & implementation plan

- **In scope (files/behaviors):**
  - `path/to/file.ts` — <what changes>
- **Out of scope (explicitly):**
  - <anything adjacent that will NOT be touched — ScopeGuard boundary>
- **Dependencies:** none | <packages + versions + justification>
- **Rollback plan:** <revert commit SHA strategy, feature flag, or "n/a — docs only">

## G2 — Verification evidence
<!-- Real output only. Never fabricate. Gate table: docs/sdlc/WORKFLOW.md §3 -->

- **Q1 Type-check** (`npm run lint`):
  ```
  <paste real output>
  ```
- **Q2 Tests** (`npm test`, or manual verification steps while no runner exists):
  ```
  <paste real output / manual steps + observed results>
  ```
- **Q3 Build** (`npm run build`, if UI/config):
  ```
  <paste real output>
  ```
- **Q4 Server smoke** (if API/server):
  ```
  <paste /api/health output>
  ```
- **Q5 Security review** (if HIGH/CRITICAL or server/auth/secrets):
  - checklist link: <reviewer + date, or "pending at G3">

## AI provenance (required if AI-authored)
<!-- Policy: docs/sdlc/AI_PROVENANCE.md -->

- **Authoring tool:** <assistant name/session — no model-provider secrets>
- **Human sponsor:** <person who requested and supervised the work>
- **Intent (what the human asked for):** <verbatim or faithful summary>
- **Known limitations / not done:** <honest gaps; "none" only if true>
- **Attestation:** I confirm verification evidence above is real output from runs I performed,
  and I have not approved or merged this change myself.

## G3 — Approvals (filled by humans)

- **Reviewer:** <name> — checklist passed: yes/no — date:
- **Decision:** approved | requested changes | rejected
- **Notes:** <review comments>

## G4 — Release (filled by release owner)

- **Merged SHA:**
- **Released:** <version/date or "n/a">
- **Rollback exercised?** n/a | yes | no
- **Lessons / follow-ups:** <new CR IDs if any>
```

---

## Rules

1. **One CR = one scope.** Follow-ups get their own CR (never bundle silently).
2. **Tier floors are mandatory** — security/auth changes are HIGH+ even if a box looks unchecked.
3. **Evidence must be real.** Pasted output must match what the commands actually produce.
4. **The PR template and CR must agree** on tier and scope; reviewers check this first
   ([`REVIEW_CHECKLIST.md`](REVIEW_CHECKLIST.md) §1).
5. **Closing:** the CR closes automatically only when linked to a merged PR containing its ID.
   Rejected/abandoned CRs get a closing comment with rationale.
