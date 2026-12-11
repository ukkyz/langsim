# Repository Review — 2026-12-11 (Arena)

**Repository:** `ukkyz/langsim` (LangChain Unified SDLC Governance & Delegated Coding Simulator)
**Reviewed commit:** `54fdc26` ("first commit") on branch `arena/9acbeec2-langsim`
**Scope:** all 23 tracked files (~6,400 lines), plus live verification of the server, API, and state machine.

All findings below were validated by running the code (not just reading it), except where
explicitly marked *code-reading only*. No repository files were modified during the review;
the working tree was clean afterwards (only a gitignored `node_modules/` was installed for testing).

---

## How to read this document

| Severity | Meaning |
| --- | --- |
| 🔴 **Critical** | Exploitable security issue, or the documented happy path is broken |
| 🟠 **High** | Real bug or structural gap that misleads users/maintainers |
| 🟡 **Medium** | Correctness/robustness issue with limited blast radius |
| 🔵 **Low** | Developer-experience, polish, maintainability |

Each finding lists: **where**, **what**, **evidence**, **why it matters**, **suggested fix**.

---

## Summary (highest value first)

| # | Sev | Finding | File(s) |
| --- | --- | --- | --- |
| 1 | 🔴 Critical | SSRF guard bypass via bracketed IPv6 / redirects / DNS rebinding | `server.ts` |
| 2 | 🔴 Critical | `npm start` crashes immediately (`Named export 'Request' not found`) | `package.json`, `server.ts` |
| 3 | 🔴 Critical | `npm install` fails out of the box (esbuild/vite ERESOLVE conflict) | `package.json` |
| 4 | 🟠 High | Production SPA fallback route is dead code under Express 4 | `server.ts` |
| 5 | 🟠 High | Unauthenticated API-key proxy bound to `0.0.0.0` | `server.ts` |
| 6 | 🟠 High | README documents the wrong env file; README is the generic template | `README.md` |
| 7 | 🟠 High | Checkpoint restore does not rewind traces | `src/engine/sdlcStateMachine.ts` |
| 8 | 🟠 High | Trace waterfall timing is wrong (`addSpan` start times) | `src/engine/sdlcStateMachine.ts` |
| 9 | 🟠 High | Zero tests, zero CI | repo-wide |
| 10 | 🟡 Medium | Per-agent overrides silently beat "Server Gemini API" mode | `src/engine/aiClient.ts`, `src/components/AiEndpointConfigModal.tsx` |
| 11 | 🟡 Medium | `tsconfig.json` lacks `strict`; no ESLint | `tsconfig.json` |
| 12 | 🟡 Medium | Gemini model allowlist duplicated in three places; silent fallback | `server.ts`, `src/engine/aiClient.ts`, `src/components/AiEndpointConfigModal.tsx` |
| 13 | 🔵 Low | Modal UX/a11y gaps (stale error, no Escape/focus trap) | `src/components/CustomJiraModal.tsx`, `AiEndpointConfigModal.tsx`, `MermaidArchitectureModal.tsx` |
| 14 | 🔵 Low | Developer-experience rot (vite `__dirname`, dead plugin, `clean` script, LICENSE, fonts) | `vite.config.ts`, `package.json`, repo root |

---

## 1. 🔴 SSRF guard bypass in the custom-endpoint proxy

**File:** `server.ts` — `isPrivateOrLoopbackHost()` and the `protocol !== 'gemini-proxy'` branch of `POST /api/ai/reason`

**What.** The guard inspects `parsedUrl.hostname` with `net.isIP()`, but the WHATWG `URL` API keeps
brackets in `hostname` for IPv6 literals (`'[::1]'`, `'[::ffff:127.0.0.1]'`). `net.isIP()` returns `0`
for bracketed forms, so neither the IPv4 nor the IPv6 branch matches and the function falls through to
`return false` — i.e. **the address is treated as public**.

**Evidence (live, verified during review).** A local echo server was started on `127.0.0.1:9099` and the
app's proxy was pointed at it:

```
customEndpointUrl = http://127.0.0.1:9099/internal          -> blocked ("blocks private...")   ✅
customEndpointUrl = http://localhost:9099/internal          -> blocked                         ✅
customEndpointUrl = http://[::1]:9099/internal              -> guard PASSED (connect refused only because
                                                                the echo server was IPv4-only)
customEndpointUrl = http://[::ffff:127.0.0.1]:9099/internal -> guard PASSED, request executed:
                                                                {"text":"PWNED: I am an internal service. /internal",...}
customEndpointUrl = http://[::ffff:169.254.169.254]/latest/meta-data/
                                                           -> guard PASSED, request went out
                                                                (upstream answered HTTP 501)
```

Additional bypass vectors present in the same code path (*code-reading only*, standard behavior):

- **Redirects:** `fetch()` is called with the default `redirect: 'follow'` and the redirect target is
  never re-validated. A public URL that 302s to `http://169.254.169.254/` bypasses the initial check.
- **DNS rebinding:** only the hostname *string* is checked; `fetch` resolves DNS separately, so a
  hostname that first resolves public (or is checked against nothing) can resolve private at connect time.
- **`localhost.` (trailing dot):** passes the guard (`isIP() === 0`, not in the literal list).

**Why it matters.** This is the only validation standing between an unauthenticated request (see #5) and
server-side requests to loopback, RFC1918, link-local, and cloud-metadata services.

**Suggested fix.**
1. Strip brackets (`hostname.replace(/^\[|\]$/g, '')`) before `net.isIP()`.
2. Resolve the hostname (e.g. `dns.lookup` with `all: true`) and check **every** resolved address.
3. Use `redirect: 'manual'` (or re-run the full guard on each `Location` hop).
4. Reject non-standard ports if the use case allows, and add unit tests for every vector above.

---

## 2. 🔴 `npm start` crashes immediately

**Files:** `package.json` (`"start": "node server.ts"`), `server.ts` line 2

**What.** `server.ts` imports types as values:

```ts
import express, { Request, Response } from 'express';
```

Node 22's native TypeScript type-stripping does not remove value-style type imports, and Express 4 is
CommonJS, so the named exports `Request`/`Response` do not exist at runtime.

**Evidence (verified).**

```
$ PORT=3111 node server.ts
file:///home/user/langsim/server.ts:2
import express, { Request, Response } from 'express';
                  ^^^^^^^^^^^^^^^^^^^^
SyntaxError: Named export 'Request' not found. The requested module 'express' is a CommonJS module...
```

**Why it matters.** The documented production entrypoint is dead on arrival; there is no working way to
run the built app via npm scripts (see also: no script sets `NODE_ENV=production`, so the
`express.static(dist)` branch in `server.ts` is unreachable — `npm run build` output is never served
by `npm start`).

**Suggested fix.** Use `import type { Request, Response } from 'express'` (one-line fix), run `start`
through `tsx`, or add a real build step for the server; add a script that sets
`NODE_ENV=production` for the static-serving branch.

---

## 3. 🔴 `npm install` fails out of the box

**File:** `package.json`

**What.** npm's resolver rejects the dependency tree as committed:

**Evidence (verified).**

```
$ npm install
npm error code ERESOLVE
npm error While resolving: vite@8.4.2
npm error Found: esbuild@0.25.12   (dev dependency "esbuild": "^0.25.0")
npm error Could not resolve dependency:
npm error   peerOptional esbuild@"^0.27.0 || ^0.28.0" from vite@8.4.2
```

The README instructs `npm install`, so the documented setup path cannot succeed. The repo ships
`bun.lock` (so `bun install` works), but there is **no `package-lock.json`**, meaning npm installs are
also non-reproducible even after the conflict is fixed. Workaround used during review:
`npm install --legacy-peer-deps`.

**Why it matters.** First-run friction is the worst kind of friction; any contributor following the
README hits a hard failure before seeing the app.

**Suggested fix.** Bump `esbuild` to `^0.28.0` (or remove it — no script references it directly),
verify `npm install` succeeds cleanly, and commit a `package-lock.json` if npm is the supported path
(otherwise document `bun install` as the only supported installer).

---

## 4. 🟠 Production SPA fallback route is dead code under Express 4

**File:** `server.ts` — `app.get('*path', ...)`

**What.** `'*path'` is Express 5 / path-to-regexp v8 syntax (named wildcard). The project uses
Express 4.22 (path-to-regexp 0.1.7), where the pattern is transformed into a regex that requires a
**literal trailing `path`** segment.

**Evidence (verified).** A minimal Express 4.22 app with the same route:

```
/            -> 404 (Express default HTML)
/foo         -> 404
/foo/bar     -> 404
/index.html  -> 404
/sub/path    -> 200 FALLBACK_OK
```

**Why it matters.** In production mode (`NODE_ENV=production`), any non-file URL returns Express's
default 404 HTML instead of `dist/index.html`. The app currently has no client-side router, so the
impact is limited to deep links/unknown paths — but the fallback is silently broken and will bite the
moment routing is added.

**Suggested fix.** Use `app.get('*', ...)` for Express 4, or upgrade to `express@5` +
`@types/express@5` and keep `'*path'`. Add a smoke test for the production branch.

---

## 5. 🟠 Unauthenticated API-key proxy bound to `0.0.0.0`

**File:** `server.ts` — `app.listen(PORT, '0.0.0.0', ...)`, `POST /api/ai/reason`, `/api/health`

**What.** The server listens on all interfaces with no authentication or rate limiting on the AI
proxy. Additional gaps in the same handler:

- **No timeout on the Gemini call** (`ai.models.generateContent`); the custom-endpoint route has a 15 s
  abort, but `clearTimeout()` fires *before* `upstreamRes.text()`, leaving body reads unbounded.
- **No response-size cap** on upstream bodies (full `rawText` is relayed to the client).
- **`systemInstruction` is not length-limited** — only `prompt` is capped at 16,000 chars; the real
  bound is the 512 kb `express.json` limit, which still allows large bills/abuse.
- **Malformed JSON bodies return an HTML error page** with a stack trace (NODE_ENV is never
  production), which then breaks the client's `await res.json()` in `src/engine/aiClient.ts`
  (the user sees a confusing `Unexpected token '<'` style error instead of a real message).

**Evidence (verified).** `/api/health` and `/api/ai/reason` respond correctly with no credentials;
oversized prompts return a proper 400 JSON error; malformed JSON returned the HTML page shown above.

**Why it matters.** Anyone on the same network can spend the `GEMINI_API_KEY` (16k-char prompts) or use
the server as an open relay to arbitrary public URLs (with the server's IP), and — combined with #1 —
reach internal services.

**Suggested fix.** Bind `127.0.0.1` by default (opt into `0.0.0.0`), add a shared-secret header or
simple token for `/api/*`, add rate limiting, enforce a total request timeout (including body read)
and a max upstream response size, cap `systemInstruction`, and add a JSON error handler middleware.

---

## 6. 🟠 README documents the wrong env file — and is otherwise the generic template

**File:** `README.md`, `.env.example`, `server.ts` (`import 'dotenv/config'`)

**What.** README step 2: *"Set the `GEMINI_API_KEY` in `.env.local`"*. But:

- `dotenv/config` reads only `.env` — **verified**: with both `.env` and `.env.local` present, dotenv
  injected the value from `.env` and ignored `.env.local`.
- Vite's `loadEnv` never writes into `process.env` (verified in `vite/dist/node`), so Vite's
  `.env.local` handling does not rescue the server side either.

A user following the README gets `geminiConfigured: false` from `/api/health` and a 503 on every
Gemini call, with no indication why.

Beyond that, the README is the untouched AI Studio template ("Run and deploy your AI Studio app"):
no description of what the simulator does, no script reference (`dev` / `build` / `lint` / `start`),
no production build+run instructions, no mention that `npm install` currently fails (#3), no security
notes for the proxy (#1/#5), no architecture pointer (the app has a Mermaid architecture modal and
`metadata.json` description worth reusing).

**Suggested fix.** Document `.env` (or make `server.ts` load `.env.local` explicitly via
`dotenv.config({ path: ['.env.local', '.env'] })`), rewrite the README around the actual app, and
include a troubleshooting line for `geminiConfigured: false`.

---

## 7. 🟠 Checkpoint restore does not rewind traces

**File:** `src/engine/sdlcStateMachine.ts` — `restoreCheckpoint()`

**What.** Restore rolls back `state`, `files`, and `checkpoints` (via `checkpoints.slice`), but leaves
`bundle.traces` (and `bundle.logs`) untouched. Spans produced by *discarded* future checkpoints stay
visible forever. Restoring while an interrupt is active also leaves a permanent `paused` span
(`resumeFromInterrupt` clears paused spans; `restoreCheckpoint` does not).

**Evidence (verified).** A scratch harness ran 6 steps (8 spans, 7 checkpoints), restored `ckpt_002`:

```
RESTORE: traces before=8 after=8 (traces NOT rewound) ckpts=3
         currentNode=node_1_triage activeInterrupt=null
RESTORE-DURING-INTERRUPT: paused spans before=1 after=1 (stale paused span remains=true)
```

**Why it matters.** Time-travel ("MemorySaver Time-Travel") is a headline feature, and the LangSmith
Traces tab then reports spans, token totals, and cumulative latency for work that was un-done — the
audit view silently lies after using the feature it advertises.

**Suggested fix.** Derive the retained span set from the retained checkpoints (truncate traces at the
restore point, or tag spans with their checkpoint id and filter), clear/mark `paused` spans on restore,
and consider the same treatment for the log stream (or clearly label post-restore entries).

---

## 8. 🟠 Trace waterfall timing is wrong

**File:** `src/engine/sdlcStateMachine.ts` — `addSpan()`

**What.**

```ts
const startTimeMs = params.parentSpanId === 'span_root' ? totalMs : totalMs;
```

Both ternary branches are identical: every span starts at the maximum end-time of *all existing spans*.
Child spans are appended after their parent, so each child starts **after its parent ends**, and
parents/children are laid out sequentially instead of nested.

**Why it matters.** The waterfall bar in `src/components/InspectorPanel.tsx` is computed from
`startTimeMs` / `durationMs`, so the traces visualization — a core feature — shows impossible timings
(children outside the parent). Related: the "Cumulative Latency" metric sums *all* span durations
including nested children, double-counting the same wall-clock time.

**Suggested fix.** Child spans should start at their parent's `startTimeMs` (plus an offset), siblings
should be allowed to overlap, and the summary metric should either sum only leaf spans or be renamed
to "sum of span durations".

---

## 9. 🟠 Zero tests, zero CI

**Files:** repo-wide (no `*.test.*`, no test runner, no `.github/workflows`; single commit)

**What.** `npm run lint` is `tsc --noEmit` only — type-checking is the entire quality gate. There is
no ESLint, no formatter config, and no CI.

**Why it matters.** ~1,400 lines of branching governance logic (`src/engine/sdlcStateMachine.ts`) plus
a security-critical SSRF guard have no regression safety net. Findings #1 and #7 were found by manual
probing; both would have been caught by modest unit tests.

**Evidence (positive).** A scratch harness drove **all four preset scenarios to completion** during
the review, confirming the core transitions work today — and doubling as a ready-made starting point
for a test suite:

```
A(full):     finished=true  path: node_1 → gate_1 → node_2 → gate_2 → 2c → orchestrator → … → END
B(fast):     finished=true  (fast-track bypasses Node 2/Gate 2 as designed)
C(escalate): finished=true  (ScopeGuard escalates backward to Node 2, riskTier LOW → HIGH)
D(shell):    finished=true  (ShellGate DENY → coder → verifier → ALLOW_ONCE → verifier)
```

**Suggested fix.**
1. Add Vitest (or `node:test`) with two suites: `isPrivateOrLoopbackHost` (all bypass vectors from #1)
   and state-machine transitions (per-scenario paths, remediation loop bounds, shell-gate deny/allow,
   scope escalation, restore consistency from #7).
2. Add GitHub Actions: `npm ci` → `npm run lint` → tests → `npm run build`.
3. Add ESLint with `eslint-plugin-react-hooks` (see #11).

---

## 10. 🟡 Per-agent overrides silently beat "Server Gemini API" mode

**Files:** `src/engine/aiClient.ts` (`resolveAgentEndpoint`, `invokeConfiguredAiEndpoint`),
`src/components/AiEndpointConfigModal.tsx`

**What.** `resolveAgentEndpoint` returns an enabled `overrides[group]` **regardless of `config.mode`**,
and the modal renders the override UI whenever `mode !== 'deterministic'` — including `gemini_server`.
So a user who enables an override while in "Server Gemini API" mode has that agent group's traffic
routed to the custom URL via the server proxy instead of Gemini, with no indication anywhere in the UI.
(There is no UI path that *disables* overrides when switching modes.)

Related, same area: switching into `custom_endpoint` mode injects the placeholder
`https://api.example.com/v1/chat/completions` as the default URL, so an immediate "Test Endpoint"
fails with a confusing upstream error.

**Why it matters.** Silent misrouting in exactly the mode users pick to *avoid* custom endpoints;
the header badge still says `Gemini (<model>)`.

**Suggested fix.** Honor `mode` first in `resolveAgentEndpoint` (overrides only apply in
`custom_endpoint` mode), or visibly badge overridden agent groups in the modal and header; clear/flag
placeholder URLs on mode switch.

---

## 11. 🟡 Type-safety and linting are weaker than they look

**Files:** `tsconfig.json`, repo-wide

**What.** No `strict` (or `noImplicitReturns`, `noUncheckedIndexedAccess`). Notably,
`computeNextNodeAfterCurrent()` in `src/engine/sdlcStateMachine.ts` has **no `default` case**: under
non-strict settings an unknown `currentNode` returns `undefined` silently and the next line
`meta.label` throws at runtime.

**Evidence (verified).** `npx tsc --noEmit --strict` passes with **0 errors** on the installed
TypeScript 7.0.2 — enabling `strict` today is free. The existing `lint` script passes as-is.

Also missing: ESLint. Two React hooks dependency arrays are only safe by luck and would be flagged
immediately by `eslint-plugin-react-hooks`:

- `src/components/ExecutionStreamPanel.tsx` — `useEffect(..., [activeInterrupt?.interruptId])`
- `src/components/InspectorPanel.tsx` — `useEffect(..., [files.length])`

**Suggested fix.** Flip `"strict": true`, add a `default:` (or exhaustive check) in
`computeNextNodeAfterCurrent`, add ESLint + the React hooks plugin to the `lint` script.

---

## 12. 🟡 Gemini model allowlist duplicated in three places; silent fallback

**Files:** `server.ts` (`ALLOWED_GEMINI_MODELS`, `/api/health` `defaultModel` literal),
`src/engine/aiClient.ts` (`DEFAULT_AI_ENDPOINT_CONFIG.defaultModel`),
`src/components/AiEndpointConfigModal.tsx` (hardcoded `<option>` list)

**What.** The model IDs (`gemini-4-hydrogen`, `gemini-3.5-flash-lite`) and the default are repeated
in at least four literals. A model outside the server's allowlist is **silently** replaced with the
default (the response's `model` field reveals it only if someone reads it closely); if the allowlisted
IDs themselves go stale, every AI-mode call 500s.

**Why it matters.** Three-file edits for any model change, and failure modes are quiet. The IDs should
also be re-verified against current Gemini API documentation.

**Suggested fix.** Export one shared constant module (e.g. `src/engine/models.ts`) imported by server
and client, generate the `<select>` options from it, and surface a warning log/UI note when a requested
model is downgraded.

---

## 13. 🔵 Modal UX/accessibility gaps

**Files:** `src/components/CustomJiraModal.tsx`, `src/components/AiEndpointConfigModal.tsx`,
`src/components/MermaidArchitectureModal.tsx`

**What.**
- `CustomJiraModal` keeps `error` state across opens: fail validation → error shows; fix and relaunch →
  modal closes; reopen → the stale "Jira Key and Ticket Summary are required." error is still rendered
  (state is not reset when `isOpen` flips).
- None of the three modals close on `Escape` or overlay click, and none trap focus (screen-reader and
  keyboard users can tab into the page behind the overlay).
- `AiEndpointConfigModal`'s `useEffect` depends on `[isOpen, config]`, so an external `config` change
  while open resets the draft and discards in-progress edits (minor, currently unlikely).

**Why it matters.** These are the primary interactive surfaces; the stale error is visibly wrong and
the a11y gaps affect basic keyboard operation.

**Suggested fix.** Reset local state on open (key the modal component or reset in the effect), add an
Escape/overlay handler and a focus trap (or use a small headless-dialog primitive), fix the effect deps.

---

## 14. 🔵 Developer-experience rot

| Where | Issue | Suggested fix |
| --- | --- | --- |
| `vite.config.ts` | Uses `__dirname`; Vite logs *"config uses features unsupported by `configLoader: 'native'` … planned to become the default"* — future breakage | Use `import.meta.dirname` |
| `vite.config.ts` | `copy-unbundled-src-assets` plugin copies `src/assets/`, which **does not exist** (comment references "generate_image output") — dead code | Remove the plugin or restore the directory it expects |
| `package.json` | `"clean": "rm -rf dist server.js"` — `server.js` is never produced by any script | Drop `server.js` or add the build step that emits it |
| repo root | Public GitHub repo (`ukkyz/langsim`) has no `LICENSE` | Add one (MIT/Apache-2.0) |
| `index.html` | Hard dependency on Google Fonts CSS (offline/degraded environments fall back silently) | Self-host or accept with a note |
| `bun.lock` vs npm | Lockfile manager mismatch (see #3) | Pick one and commit its lockfile |

---

## Appendix A — Verification log (commands run during review)

All executed against the checkout; scratch files were kept in `/tmp` and no tracked file was modified.

```bash
# Install (fails as committed; workaround used for further testing)
npm install                                  # -> ERESOLVE esbuild/vite (finding #3)
npm install --legacy-peer-deps               # -> OK

# Type-checking
npm run lint                                 # -> passes (tsc --noEmit, non-strict)
npx tsc --noEmit --strict                    # -> passes, 0 errors (finding #11)

# Server entrypoints
PORT=3111 node server.ts                     # -> SyntaxError: Named export 'Request' not found (#2)
PORT=3112 npx tsx server.ts                  # -> starts; /api/health, root, validation verified

# API behavior (against tsx dev server)
curl -s localhost:3112/api/health            # -> {"ok":true,"geminiConfigured":false,...}
curl -X POST .../api/ai/reason -d '{"prompt":"hi"}'                     # -> 503 no key
curl -X POST .../api/ai/reason -d '<20k-char prompt>'                   # -> 400 JSON
curl -X POST .../api/ai/reason -d 'not json'                            # -> HTML error page (#5)
curl -X POST .../api/ai/reason -d '...169.254.169.254...'               # -> blocked ✅
curl -X POST .../api/ai/reason -d '...[::ffff:127.0.0.1]:9099...'       # -> BYPASS, internal echo returned (#1)
curl -X POST .../api/ai/reason -d '...[::ffff:169.254.169.254]...'      # -> BYPASS, request left the host (#1)

# Express SPA fallback (#4)
node /tmp/expr_test.cjs                      # -> only '/sub/path' matches; '/', '/foo', '/foo/bar' -> 404

# dotenv env loading (#6)
node -e "require('dotenv').config()"         # -> reads .env only; .env.local ignored

# State machine end-to-end (#7, #9)
npx tsx /tmp/sm_test.ts                      # -> scenarios A/B/C/D all finish; restore leaves traces (#7)
```

## Appendix B — Suggested implementation order

1. **Security PR:** #1 (SSRF guard) + #5 (bind/auth/timeouts/size caps) + tests for the guard (#9).
2. **Make it runnable:** #2 (`npm start`), #3 (`npm install`), #4 (SPA fallback), #6 (README/env).
3. **Correctness:** #7 (restore rewinds traces), #8 (span timing), #10 (override/mode precedence).
4. **Quality foundation:** #9 (test runner + CI), #11 (`strict` + ESLint), #12 (centralized models).
5. **Polish:** #13 (modals), #14 (DX rot).
