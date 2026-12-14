#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="$ROOT/rust/laravel-app"

if ! command -v cargo >/dev/null 2>&1; then
  echo "Rust is required. Install Rust 1.99+ and the Laravel CLI first." >&2
  exit 1
fi
if [[ ! -f "$APP_DIR/.env" ]]; then
  echo "Missing $APP_DIR/.env. Copy .env.example to .env, then run 'cargo run -- key:generate' from rust/laravel-app." >&2
  exit 1
fi
mkdir -p "$APP_DIR/storage/app" "$APP_DIR/storage/workflows" "$APP_DIR/storage/agent-memory"

(
  cd "$APP_DIR"
  cargo run
) &
RUST_PID=$!

cleanup() {
  kill "$RUST_PID" 2>/dev/null || true
  wait "$RUST_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

cd "$ROOT"
RUST_API_ORIGIN="${RUST_API_ORIGIN:-http://127.0.0.1:8000}" npm run dev
