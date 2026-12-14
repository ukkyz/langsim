# Laravel Rust host

Runnable Laravel Rust HTTP host for the LangSim engine API. `src/main.rs` boots the framework; `src/routes/api.rs` registers the health, workflow, step, and approval endpoints. The API stores serialized workflow snapshots under `LANGSIM_STORAGE` and calls the Rig parallel-review layer on architecture-review entry when `OPENAI_API_KEY` is configured.

The React/Vite UI does not call this host directly from browser code. During local development, root `server.ts` forwards same-origin `/api/engine/*` requests to the Rust host, so local browser pages never need hard-coded localhost URLs or CORS access.

See [`../README.md`](../README.md) for environment setup and the connected dev command. The local filesystem store and deterministic verifier are development integrations, not production storage or sandbox isolation.
