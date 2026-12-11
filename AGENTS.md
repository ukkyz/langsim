# AGENTS.md — Operating Manual for AI Coding Assistants

> **Audience:** AI agentic coding assistants (Arena, Claude Code, Codex, Copilot, etc.) operating in
> this repository. Humans should read it too — it defines the compliance contract for AI-made changes.
>
> **Companion documents:** all governance lives in [`docs/sdlc/`](docs/sdlc/README.md).
> This file is the short, hard-rules version an agent must follow on every turn.

---

## 1. What this repository is

`langsim` — an interactive enterprise SDLC governance simulator (React 19 + Vite + Express).
It *models* LangGraph HITL interrupts, risk triage, ADRs, and ServiceNow change requests.
The real repository must **practice the same discipline it simulates** (see
[`docs/sdlc/WORKFLOW.md`](docs/sdlc/WORKFLOW.md)).

## 2. The Golden Rule

> **No change ships without a human approval.**
> AI assistants may prepare, implement, verify, and document — they may never approve, merge, or
> release their own work. Four-eyes principle is non-negotiable (see
> [`docs/sdlc/AI_PROVENANCE.md`](docs/sdlc/AI_PROVENANCE.md)).

## 3. Mandatory pipeline for every change

Whether the change is a one-line bug fix or a new feature, follow this pipeline.
Stages and gates are defined in [`docs/sdlc/WORKFLOW.md`](docs/sdlc/WORKFLOW.md).

1. **Classify** the change against [`docs/sdlc/RISK_CLASSIFICATION.md`](docs/sdlc/RISK_CLASSIFICATION.md)
   (change type + risk tier using the four risk triggers).
2. **File a Change Request (CR)** using [`docs/sdlc/CHANGE_REQUEST_TEMPLATE.md`](docs/sdlc/CHANGE_REQUEST_TEMPLATE.md)
   — as a GitHub issue (form: `.github/ISSUE_TEMPLATE/change_request.yml`). Record it as `CR-YYYYMMDD-NNN`.
   *Fast-track:* purely cosmetic/LOW-risk doc changes may skip the CR but must say so in the PR.
3. **Architecture review** (Gate A): required for MEDIUM+ risk or any change to
   `server.ts` security logic, auth, data model, or public API. Record an ADR
   ([`docs/sdlc/ADR_TEMPLATE.md`](docs/sdlc/ADR_TEMPLATE.md)) for durable decisions.
4. **Implement** on a branch named `cr/CR-YYYYMMDD-NNN-short-slug` (or the session branch provided
   by the platform). Keep the diff scoped to the CR — no drive-by refactors (ScopeGuard rule).
5. **Verify** — run every applicable quality gate (table in WORKFLOW.md) and paste real output
   into the PR. Never fabricate, estimate, or copy test results.
6. **Attest** — fill the AI-provenance block of the PR template
   ([`docs/sdlc/AI_PROVENANCE.md`](docs/sdlc/AI_PROVENANCE.md)).
7. **Open the PR** with the required template; request human review. Wait. Do not merge.
8. **Human approves & merges** (Gate C). Release/deploy is Gate D — human only.

## 4. Hard prohibitions (never do these)

- Never modify or delete `.git/`, never force-push, never push to `main` directly.
- Never approve, merge, or close your own PR; never mark your own CR approved.
- Never weaken, bypass, or "simplify" a security control — especially
  `isPrivateOrLoopbackHost()` / SSRF validation in `server.ts`, input caps on `/api/ai/reason`,
  or secret handling. Security-relevant edits require explicit human security review.
- Never commit secrets, tokens, API keys, or `.env*` files (only `.env.example` is tracked).
- Never fabricate evidence: no invented test runs, approvals, reviewers, or CI status.
- Never expand scope beyond the CR. If the work reveals a needed follow-up, file a **new** CR —
  do not bundle it silently.
- Never delete or rewrite existing governance docs to make a change "pass".

## 5. Verification commands

```bash
npm run lint        # type-check (tsc --noEmit) — required for every change
npm run build       # production build — required for any UI/config change
npm test            # unit tests — REQUIRED once the test runner lands (see known gaps)
npx tsx server.ts   # manual smoke: /api/health returns 200 JSON
```

**Known repo gaps (do not regress, do not claim they are fixed):** the baseline audit in
[`docs/20261211-arena-review/README.md`](docs/20261211-arena-review/README.md) records open findings —
SSRF guard bypass (#1), broken `npm start` (#2), failing `npm install` (#3), dead SPA fallback (#4),
missing tests (#9). Until fixed via CR, use the documented workarounds:

- Install: `npm install --legacy-peer-deps` (plain `npm install` fails — ERESOLVE).
- Run dev: `npm run dev` (not `npm start`, which crashes — finding #2).

## 6. Code standards

- **TypeScript:** keep `tsc --noEmit` clean. Prefer `strict`-compatible code (strict mode passes
  today — finding #11). No `any` without a written justification comment.
- **State machine purity:** `src/engine/sdlcStateMachine.ts` functions are pure
  (`bundle` in → new `bundle` out). Keep them free of I/O and DOM access so they stay testable.
- **Single source of truth:** shared constants (model IDs, endpoints) must live in one module
  imported by both client and server — no new duplication (finding #12).
- **Server input handling:** every new request field is validated (type, length, allowlist) and
  errors return JSON, not HTML.
- **UI:** follow existing component patterns; modals get Escape-close and focus handling;
  React hooks effect deps must be complete (no lint-suppression to silence them).
- **Comments/docs:** explain *why*, not *what*; update the docs in `docs/` when behavior changes.

## 7. When to stop and ask the human

Stop and ask before proceeding if:

- the CR's risk tier is HIGH or CRITICAL and no human approver is available;
- the change would alter a security control, auth flow, or secret handling;
- requirements are ambiguous, or two instructions conflict (this file vs. a prompt vs. a doc);
- you are asked to bypass any gate, fabricate evidence, or merge your own work.

## 8. Document map

| Need | Document |
| --- | --- |
| Workflow, gates, RACI, quality gates | `docs/sdlc/WORKFLOW.md` |
| Risk tier rubric & escalation | `docs/sdlc/RISK_CLASSIFICATION.md` |
| Change Request template | `docs/sdlc/CHANGE_REQUEST_TEMPLATE.md` |
| Architecture Decision Record template | `docs/sdlc/ADR_TEMPLATE.md` |
| AI provenance / attestation policy | `docs/sdlc/AI_PROVENANCE.md` |
| Pre-merge reviewer checklist | `docs/sdlc/REVIEW_CHECKLIST.md` |
| Security policy & secure-coding rules | `SECURITY.md` |
| Baseline known issues (open findings) | `docs/20261211-arena-review/README.md` |
| Contribution quick-start (humans) | `CONTRIBUTING.md` |
