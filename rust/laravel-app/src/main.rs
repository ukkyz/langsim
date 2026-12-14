mod app;
mod routes;

use std::process::ExitCode;

fn main() -> ExitCode {
    app::configure().run()
}
