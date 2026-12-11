# Risk Classification Rubric

Mirrors the four risk triggers the application itself uses at *Node 1: Scope & Risk Triage*
(`src/engine/sdlcStateMachine.ts`, `src/types/sdlc.ts` — `RiskTriggers`). The real repo classifies
every change with the same vocabulary so governance language stays identical across product and codebase.

---

## 1. The four risk triggers

A change **activates** a trigger if it does any of the following:

| # | Trigger | Activated when the change… | Examples |
| --- | --- | --- | --- |
| T1 | **Touches PII / regulated data** | reads, writes, logs, or transforms personal/regulated data; changes data retention | fields like taxId/SSN, log masking, export endpoints |
| T2 | **Modifies auth / access control** | alters authentication, authorization, session, CSRF/CORS, or permission checks | `server.ts` guards, middleware, RBAC, tokens |
| T3 | **Introduces external integration** | adds outbound network calls, webhooks, third-party SDKs, or new proxy targets | new `/api` proxy routes, LLM endpoints, webhooks |
| T4 | **Alters core infrastructure / schema** | changes DB schema/migrations, CI/CD, Dockerfile, deployment config, build pipeline, or major dependencies | `vite.config.ts`, `package.json` majors, SQL |

## 2. Change types & risk tiers

| Triggers | Change type | Risk tier | Fast-track? |
| --- | --- | --- | --- |
| 0 | `BUG_FIX` / docs / cosmetic | **LOW** | ✅ Yes (G1 skipped) |
| 1 | `ENHANCEMENT` | **MEDIUM** | ❌ G1 required |
| 2 | `ENHANCEMENT` | **HIGH** | ❌ G1 required + senior reviewer |
| ≥ 3 | `NEW_APP` / platform change | **CRITICAL** | ❌ G1 + architecture review + release-owner sign-off |
| any | security fix or vulnerability remediation | **HIGH** (floor) | ❌ always |
| any | changes to the SSRF guard, secrets, or auth in `server.ts` | **HIGH** (floor) | ❌ always + security review (Q5) |

**Tier floors override counts** — a one-file auth change is HIGH even with a single trigger.

## 3. Tier → required gates & approvers

| Tier | G0 CR | G1 Architecture/ADR | Q5 Security review | G3 approver | G4 approver |
| --- | --- | --- | --- | --- | --- |
| LOW | lightweight OK | skipped (fast-track) | – | any reviewer ≠ author | release owner |
| MEDIUM | full | required (ADR or waiver note) | if T2/T3 active | any reviewer ≠ author | release owner |
| HIGH | full | required | required | senior reviewer / maintainer | release owner |
| CRITICAL | full | required + recorded human architecture sign-off | required | senior reviewer ×2 (or CODEOWNERS) | release owner + product owner |

## 4. Escalation rules (ScopeGuard)

Classification is **re-evaluated** whenever new information appears — the same retroactive
escalation the product models at *Dynamic ScopeGuard*:

1. **Scope drift:** the PR touches files not listed in the CR → return to G0, re-tier.
2. **Review discovery:** a reviewer finds an active trigger that was missed → escalate tier,
   re-run required gates (e.g., MEDIUM → add Q5).
3. **Post-merge discovery:** a defect reveals an underestimated tier → file a new CR, tier it
   correctly, and add a "Lessons" note to the original CR.
4. **Never de-escalate silently:** lowering a tier requires the reviewer's explicit approval
   comment on the CR, with rationale.

## 5. Worked examples (mapped to the app's preset scenarios)

| Scenario analogue | Trigger count | Tier | Path |
| --- | --- | --- | --- |
| "Invoice UI formatting fix" (docs/CSS/typo) | 0 | LOW | Fast-track: G0 → G2 → G3 |
| "Add a chart component using existing APIs" | 1 (T3-ish: none → treat as 0–1) | LOW–MEDIUM | as tiered |
| "New webhook ingestion endpoint" (scenario B-class) | 2 (T1+T3) | HIGH | G1 ADR + Q5 + senior review |
| "Multi-tenant KYC portal" (scenario A) | 4 | CRITICAL | full pipeline |
| "Prisma migration adding KYC columns" (scenario D) | 2 (T1+T4) | HIGH | G1 ADR + Q5 + migration rollback plan |
| "Fix: SSRF guard bypass found in audit" (finding #1) | 2 (T2+T3), security floor | HIGH | G1 + mandatory Q5 + security reviewer |

## 6. Anti-patterns (checked at G3)

- **Tier shopping:** splitting one HIGH change into several LOW PRs to dodge gates → treated as
  a compliance incident, all parts re-tiered.
- **Trigger omission:** CR leaves triggers unchecked while the diff clearly activates them →
  reviewer escalates per §4 and records it.
- **Fast-track abuse:** LOW tier on a diff touching `server.ts`/auth/deps → automatic return to G0.
