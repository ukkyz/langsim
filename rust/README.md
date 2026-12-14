# LangSim Rust engine (port workspace)

This is the Rust implementation track for the existing LangSim TypeScript simulator. The current web app remains the reference UI while the Rust crates take over its domain transitions, agent work, and visual runtime.

## Target architecture

- **Laravel Rust** (`laravel-rust`, library name `laravel`) — HTTP/Inertia application, validation, checkpoint persistence, and API routes.
- **Rig** (`rig`) — role-based agents, parallel architecture review, skills, LLM provider abstraction, and persistent per-thread conversations.
- **Bevy** (`bevy`) — native visualization client for the workflow graph and agent-office scene.
- **langsim-engine** — framework-independent state machine. It is the shared contract for the HTTP handlers and visualizer.

The crates are intentionally kept in separate packages: Bevy's renderer should not be linked into the web server binary, and the Laravel app should consume the small domain crate rather than own transition rules.

## Status

The Laravel Rust host now exposes health, thread creation/read, step, and approval-resume APIs. Workflow snapshots are atomically written as JSON checkpoint files under `LANGSIM_STORAGE` (default `storage/workflows`). The React control-room preview calls those APIs through same-origin `/api/engine/*`; the Node dev server forwards those requests to Laravel Rust on port 8000. Rig's parallel specialist review runs on architecture-review entry when `OPENAI_API_KEY` is set; without it, workflow routing and approval gates still run deterministically. The verifier is currently a deterministic pass, not a real sandbox.

The TypeScript engine remains the feature-complete behavioral reference: rich artifact generation, full interrupt payloads, detailed traces, and scenario parity are still incomplete in Rust. The verifier is currently a deterministic pass, not a real sandbox. Bevy polls a selected Laravel thread every two seconds and updates its active-agent/HITL status; it is a separate native visualizer rather than a browser-embedded canvas.

## Requirements

- Rust 1.99+ for Laravel Rust, plus Node.js (see [Laravel Rust installation](https://laravel.com/rust/docs/)).
- A provider key such as `OPENAI_API_KEY` for live Rig calls. Deterministic mode does not need a key.
- A graphics-capable target for Bevy. The visualization crate is separate from server builds.

## Packages

- `engine/` — serializable domain state and deterministic node routing.
- `agents/` — Rig roles, parallel review, skill prompts, and thread memory.
- `visualizer/` — Bevy 3D office scene with agent status polling from the Laravel API.
- `laravel-app/` — Laravel Rust HTTP application entry point and API route contract.

## Development

From a local checkout with Rust 1.99+ and Node.js installed:

```sh
cd rust/laravel-app
cp .env.example .env
cargo run -- key:generate
cd ../..
npm install
npm run dev:rust
```

Open `http://localhost:3000`. The UI calls `/api/engine/*` on its own origin; Express proxies those requests to Laravel Rust at `http://127.0.0.1:8000`. `npm run dev` alone still starts only the TypeScript reference UI and runs the Rust page in demo mode. Set `OPENAI_API_KEY` in `rust/laravel-app/.env` to enable Rig's live parallel review; otherwise the backend uses deterministic routing. The server stores local checkpoints in `rust/laravel-app/storage/workflows/`. To open the Bevy office against a thread, copy its displayed thread ID and run:

```sh
cd rust/visualizer
LANGSIM_THREAD_ID="paste-thread-id-from-preview" LANGSIM_API_ORIGIN=http://127.0.0.1:8000 cargo run
```

Build/test each Rust package once the Rust toolchain is available:

```sh
cargo test --manifest-path rust/engine/Cargo.toml
cargo test --manifest-path rust/agents/Cargo.toml
cargo check --manifest-path rust/visualizer/Cargo.toml
```

Bevy's 3D office is launched as a separate native process; it polls only the thread ID supplied through `LANGSIM_THREAD_ID`.
