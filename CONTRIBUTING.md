# Contributing

Thanks for helping improve `langsim` — an interactive enterprise SDLC governance simulator.
This repo practices the governance it simulates: **every change goes through a Change Request,
risk classification, verification evidence, and human review.**

## Quick start (humans)

```bash
npm install --legacy-peer-deps   # plain `npm install` currently fails (known finding #3)
npm run dev                      # http://localhost:3000  (do NOT use `npm start` — broken, finding #2)
npm run lint                     # type-check (tsc --noEmit)
npm run build                    # production bundle → dist/
```

Known open findings from the baseline audit: [`docs/20261211-arena-review/README.md`](docs/20261211-arena-review/README.md).
Fixing them via CR is very welcome.

## How a change lands

1. **File a CR** — GitHub issue with the *Change Request* form (`.github/ISSUE_TEMPLATE/change_request.yml`).
   Rubric: [`docs/sdlc/RISK_CLASSIFICATION.md`](docs/sdlc/RISK_CLASSIFICATION.md).
2. **Branch** — `cr/CR-YYYYMMDD-NNN-short-slug` (session branches provided by a platform are fine if
   the PR references the CR).
3. **Implement + verify** — run every applicable quality gate
   ([`docs/sdlc/WORKFLOW.md`](docs/sdlc/WORKFLOW.md) §3) and paste real output into the PR.
4. **Open the PR** with the template. If an AI assistant authored the diff, fill the
   **AI Provenance Attestation** ([`docs/sdlc/AI_PROVENANCE.md`](docs/sdlc/AI_PROVENANCE.md)).
5. **Human review** — reviewer runs [`docs/sdlc/REVIEW_CHECKLIST.md`](docs/sdlc/REVIEW_CHECKLIST.md),
   approves with a CR-referencing comment. **Authors never merge their own PRs.**
6. **Merge & close** — release owner merges; the CR closes with the merge SHA.

## Code conventions

- TypeScript strict-friendly code; keep `npm run lint` clean; no `any` without justification.
- State machine (`src/engine/sdlcStateMachine.ts`) stays pure and testable — no I/O or DOM.
- Shared constants (models, endpoints) live in one module — no duplication across client/server.
- Server routes validate all inputs and return JSON errors.
- Update `docs/` when behavior changes; governance docs change only through a CR with human approval.

## AI coding assistants

Read [`AGENTS.md`](AGENTS.md) first — it is the binding operating manual (hard rules, pipeline,
prohibitions, stop-and-ask conditions).

## Questions

Open a discussion or an issue — for anything security-sensitive, see [`SECURITY.md`](SECURITY.md).
