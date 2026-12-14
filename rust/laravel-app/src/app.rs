use laravel::foundation::ApplicationBuilder;
use laravel::prelude::Application;

use crate::routes;

pub fn configure() -> ApplicationBuilder {
    Application::configure().with_routing(|routing, _| {
        routing.api(routes::api::routes);
    })
}
