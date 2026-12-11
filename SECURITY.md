# Security Policy

## Reporting a vulnerability

- **Do not open a public issue for security vulnerabilities.**
- Use GitHub **Security Advisories** → *Report a vulnerability* on this repository
  (or contact the maintainer privately via the address on their GitHub profile).
- Expected response: acknowledgement within a few days, disclosure coordinated with the reporter.
- Once fixed, the fix ships as a normal CR (type `security`, tier HIGH floor — see
  [`docs/sdlc/RISK_CLASSIFICATION.md`](docs/sdlc/RISK_CLASSIFICATION.md)) with private pre-disclosure
  to the reporter before the public merge.

## Secure-coding standards for this repository

These are enforced at Gate G3/Q5 ([`docs/sdlc/REVIEW_CHECKLIST.md`](docs/sdlc/REVIEW_CHECKLIST.md) §3):

1. **SSRF guard integrity (`server.ts`).** `isPrivateOrLoopbackHost()` and the custom-endpoint proxy
   are security-critical. Any change requires: bracketed-IPv6 handling, redirect re-validation, and
   resolved-IP checking (baseline finding #1 in `docs/20261211-arena-review/README.md` documents the
   current bypasses — do not regress, fix only via CR). Never accept a "simplification" of this guard.
2. **Secrets.** Only `.env.example` is tracked. Real `.env*` files are gitignored; never commit keys,
   tokens, or credentials — including in test fixtures, logs, or screenshots. `GEMINI_API_KEY` is
   read server-side only and must never be exposed to the client bundle (`import.meta.env` /
   `VITE_`-prefixed vars are public by construction).
3. **Input validation.** Every `/api/*` request field is type-checked and length-capped; malformed
   bodies return JSON errors (never HTML stack traces); upstream responses are size- and
   time-bounded before relaying.
4. **Least exposure.** The server binds `127.0.0.1` by default when fixed (current `0.0.0.0` binding
   is baseline finding #5); proxy endpoints require auth before any public deployment.
5. **Dependencies.** New or bumped dependencies are justified in the CR, checked with `npm audit`,
   and reviewed for maintenance health. Lockfile changes are reviewed like code.
6. **AI-authored changes.** Security-tier work (HIGH+) requires a human security reviewer —
   an AI assistant may prepare the fix but may never approve it
   ([`docs/sdlc/AI_PROVENANCE.md`](docs/sdlc/AI_PROVENANCE.md)).

## Scope

In scope: anything in this repository (server proxy, client app, CI/docs workflows).
Out of scope: the simulated content generated *by* the app at runtime (mock diffs, fake
ServiceNow/LangSmith records are fixtures, not live systems).
