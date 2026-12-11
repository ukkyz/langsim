# Architecture Decision Record (ADR) Template

ADRs capture **durable** technical decisions: anything a future maintainer would regret not knowing.
Filed under `docs/adr/` as `NNNN-kebab-case-title.md` (4-digit sequence, e.g.
`docs/adr/0001-express-5-upgrade-for-spa-fallback.md`). Index all ADRs in `docs/adr/README.md`.

**When an ADR is required:** risk tier ≥ MEDIUM (see [`RISK_CLASSIFICATION.md`](RISK_CLASSIFICATION.md)),
or any change to `server.ts` security logic, auth, data model, public API, or dependency majors.
LOW-risk changes may skip with a "no ADR needed" note in the CR.

**Status lifecycle:** `Proposed` → `Accepted` → `Superseded by NNNN` (never delete; never rewrite
history — append a "Amendments" section if a decision is refined).

---

Copy into `docs/adr/NNNN-title.md`:

```markdown
# NNNN — <Decision title>

- **Status:** Proposed | Accepted | Superseded by NNNN
- **Date:** YYYY-MM-DD
- **CR:** CR-YYYYMMDD-NNN (required — ADRs do not exist without a change request)
- **Author:** <human name> or "AI coding assistant, sponsored by <human>"
- **Approvers:** <human architect/tech lead + date>   <!-- mandatory before "Accepted" -->

## Context

What situation forces a decision? Facts, constraints, and pressures — neutral, no solution yet.
Include: scale, security posture, compatibility constraints, and any baseline findings
(e.g. a reference into `docs/20261211-arena-review/README.md` if this ADR resolves one).

## Decision

The decision, stated decisively ("We will …"). Include the chosen option's key technical shape:
interfaces, data flow, trust boundaries, and what is explicitly **not** included.

## Alternatives considered

| Option | Why not chosen |
| --- | --- |
| <alternative A> | <trade-off that lost> |
| <alternative B> | <trade-off that lost> |

## Consequences

- **Positive:** what becomes easier/safer/faster.
- **Negative / accepted costs:** what we live with (complexity, lock-in, perf).
- **Risks & mitigations:** incl. failure modes and how we'd detect them.
- **Follow-up CRs:** any work this decision spawns (with CR IDs).

## Compliance impact

- Risk tier impact: <raises/lowers which tier for future changes — see RISK rubric>
- Gates affected: G1/G2/Q5 …
- Security review needed: yes/no (+ reviewer when done)

## Amendments

- YYYY-MM-DD — <what changed and why> (append-only; never edit prior text in place)
```

## Quality bar

- **One decision per ADR.** If you're deciding two things, write two ADRs.
- **Write for the future reader** who lacks today's chat context — no references to
  "the conversation" or transient session state.
- **AI-authored ADRs:** the *Author* may be the assistant, but *Approvers* must be humans
  ([`AI_PROVENANCE.md`](AI_PROVENANCE.md)); an unapproved ADR stays `Proposed` and cannot
  satisfy G1.
- **Link both ways:** CR → ADR, ADR → CR, PR → ADR.
