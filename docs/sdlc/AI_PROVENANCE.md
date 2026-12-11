# AI Provenance & Attestation Policy

**Purpose:** when an AI coding assistant authors a change, the repository must be able to answer,
permanently and honestly: *what was asked, what was produced, what was verified, and which human
is accountable.* This is the repository's counterpart to the product's "immutable audit trace"
concept — provenance for the codebase itself.

**Applies to:** every PR where an AI assistant wrote any part of the diff, docs, tests, or CR/ADR
text (in practice: check the box whenever an AI tool was materially involved).

---

## 1. Principles

1. **Humans stay accountable.** AI is Responsible (does the work); humans are Accountable
   (approve, merge, release). An AI can never be an approver at any gate — see RACI in
   [`WORKFLOW.md`](WORKFLOW.md).
2. **Truthful evidence only.** Test output, CI status, and reviewer sign-offs must be real.
   An AI must never fabricate, estimate, extrapolate, or copy-from-elsewhere verification results,
   and must never write a human's name in an approval field.
3. **Intent is recorded verbatim-ish.** The human sponsor's request is the source of truth for
   scope; paraphrase faithfully, don't inflate it after the fact.
4. **Limitations are declared.** "What was *not* done" is a required field — silence implies
   completeness, which is exactly what must not be implied.
5. **Provenance is append-only.** Corrections are added as new statements; original attestations
   are not deleted (same rule as ADR amendments).

## 2. Required attestation block (in every AI-authored PR)

The PR template (`.github/PULL_REQUEST_TEMPLATE.md`) contains this block — it must be filled:

```markdown
## AI Provenance Attestation
<!-- Policy: docs/sdlc/AI_PROVENANCE.md — required if AI wrote any part of this diff -->

- **AI assistant:** <tool name + session/branch id> (e.g. "Arena agent, branch cr/CR-20261211-001")
- **Human sponsor:** <person who requested the work and supervised this session>
- **Requested intent:** <what the human asked for — faithful summary or quote>
- **Scope covered:** <files/features the AI touched>
- **Verification performed:** <commands run + where output is pasted (CR or below)>
- **Known limitations / out of scope:** <honest list; "none" only if genuinely true>
- **Self-check:** I did not approve this PR, did not merge it, did not fabricate evidence,
  and did not modify governance documents to make this change pass.
```

## 3. What the human sponsor is accountable for

The sponsor's approval comment at G3 confirms, in substance:

- [ ] they understand the diff (not rubber-stamping);
- [ ] the intent statement matches what they actually asked for;
- [ ] verification evidence is plausible and was spot-checked (re-run at least one command);
- [ ] risk tier and scope are correct (they re-classify if not);
- [ ] any AI-stated limitation is acceptable for merge.

A sponsor who cannot honestly check these must request changes — approval is a human judgment,
never a formality, and never auto-granted by the same agent that authored the diff.

## 4. What AI assistants must do (and never do)

**Must:**

- Fill the attestation block completely and honestly in the PR and CR.
- Keep session/branch traceability: branch name carries the CR ID; PR references the CR.
- Paste real command output for every gate claimed (format in [`WORKFLOW.md`](WORKFLOW.md) §3).
- Disclose when a required gate could not be run (e.g. no test runner yet) instead of skipping quietly.
- Stop and ask when requirements are ambiguous or a gate would be bypassed
  ([`AGENTS.md`](../../AGENTS.md) §7).

**Never:**

- ❌ approve, merge, or close its own PR; request its own review;
- ❌ write a human's name, fake approval, or "LGTM" in any approval field;
- ❌ fabricate or embellish test/CI/security results;
- ❌ weaken a governance document, checklist, or security control to make its own change pass
  (governance edits go through a CR like any other change, with human approval);
- ❌ hide scope drift — new discoveries become a new CR, not extra diff lines.

## 5. Retention & audit

| Artifact | Where | Retention |
| --- | --- | --- |
| CR (classification, evidence, approvals) | GitHub issue | forever (append-only comments) |
| PR + attestation + review thread | GitHub PR | forever |
| ADR (if G1) | `docs/adr/` | forever (superseded, never deleted) |
| Merge SHA linked on CR | issue close comment | forever |

**Audit question this enables:** *"Show me every merged change an AI authored, who sponsored it,
what it was meant to do, and what evidence was produced."* — answerable from CR + PR links alone.

## 6. Baseline disclosure

New AI-authored changes must not contradict or silently "fix away" the open findings in
[`../20261211-arena-review/README.md`](../20261211-arena-review/README.md). Fixing one is a
first-class CR; referencing it in the PR (e.g. "resolves finding #7") keeps the audit chain intact.
