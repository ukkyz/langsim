# LangSim Rust Control Room

LangSim is an interactive SDLC governance simulator. Its existing TypeScript application remains the feature-complete behavioral reference while the Rust port is built alongside it.

## Rust target stack

- **[Laravel Rust](https://laravel.com/rust)** for the web app, typed routes, validation, durable checkpoints, and Inertia integration.
- **[Rig](https://github.com/0xPlaygrounds/rig)** for multi-agent orchestration, specialist skills, provider-agnostic LLM calls, and per-thread memory.
- **[Bevy](https://github.com/bevyengine/bevy)** for the 2D workflow graph and 3D agent-office visualization.
- **`rust/engine`** for framework-independent, serializable workflow state and node routing.

The Rust migration is deliberately incremental. The Laravel Rust host now handles workflow creation, state reads, step transitions, approval resumes, and file-backed checkpoints. The control-room UI connects through a same-origin API proxy when run with `npm run dev:rust`; Rig's parallel specialists are enabled when `OPENAI_API_KEY` is configured. The TypeScript engine remains the feature-complete behavioral reference: full artifact generation, detailed traces, and all scenario paths are not ported yet. The Rust verifier is currently a deterministic stand-in, not a sandbox. Bevy can poll a selected Rust workflow thread as a separate native office visualization.

See [`rust/README.md`](rust/README.md) for package layout, prerequisites, and migration notes.

## Run the reference UI

Requirements: Node.js.

```sh
npm install
npm run dev
```

The browser simulator has deterministic mode built in. For live Gemini calls, set `GEMINI_API_KEY` in your local environment. `npm run dev` alone does not start the Rust backend.

## Run the wired Rust web version

Requirements: Rust 1.99+, Node.js, and npm. The control room proxies same-origin `/api/engine/*` calls to the Laravel Rust host on port 8000.

```sh
cd rust/laravel-app
cp .env.example .env
cargo run -- key:generate
cd ../..
npm install
npm run dev:rust
```

Open `http://localhost:3000`. Add `OPENAI_API_KEY` to `rust/laravel-app/.env` to enable the parallel Rig architecture review; without it, Laravel still persists and advances the deterministic workflow.

## Validate the web UI

```sh
npm run lint
npm run build
```

Rust toolchain and Laravel Rust CLI setup instructions are in `rust/README.md`. Rust 1.99+ is required by the current Laravel Rust beta.
