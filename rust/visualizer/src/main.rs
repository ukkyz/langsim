use std::{
    sync::{mpsc::{self, Receiver}, Mutex},
    thread,
    time::Duration,
};

use bevy::prelude::*;
use serde::Deserialize;

#[derive(Component, Clone, Copy)]
enum AgentRole {
    Triage,
    Privacy,
    Security,
    Infrastructure,
    Coder,
    Verifier,
    Release,
}

#[derive(Component, Clone, Copy, PartialEq, Eq)]
enum AgentStatus {
    Waiting,
    Working,
    Approval,
    Complete,
}

#[derive(Resource)]
struct WorkflowView {
    active: AgentRole,
    paused_for_approval: bool,
    api_connected: bool,
    current_node: String,
    checkpoint_number: u32,
    thread_id: Option<String>,
}

#[derive(Deserialize)]
struct WorkflowSnapshot {
    current_node: String,
    awaiting_approval: bool,
    checkpoint_number: u32,
}

enum BackendUpdate {
    Snapshot(WorkflowSnapshot),
    Unavailable,
}

#[derive(Resource)]
struct BackendFeed {
    receiver: Option<Mutex<Receiver<BackendUpdate>>>,
}

fn main() {
    App::new()
        .insert_resource(ClearColor(Color::srgb(0.035, 0.055, 0.085)))
        .insert_resource(WorkflowView {
            active: AgentRole::Triage,
            paused_for_approval: false,
            api_connected: false,
            current_node: "start".to_owned(),
            checkpoint_number: 0,
            thread_id: std::env::var("LANGSIM_THREAD_ID").ok(),
        })
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(Window {
                title: "LangSim · Agent Office".into(),
                resolution: (1280, 800).into(),
                ..default()
            }),
            ..default()
        }))
        .add_systems(Startup, (setup_office, start_backend_polling).chain())
        .add_systems(Update, (poll_backend_updates, update_agent_status, rotate_office, keyboard_controls, show_status_in_title))
        .run();
}

fn start_backend_polling(mut commands: Commands, view: Res<WorkflowView>) {
    let Some(thread_id) = view.thread_id.clone() else {
        commands.insert_resource(BackendFeed { receiver: None });
        return;
    };
    let (sender, receiver) = mpsc::channel();
    let api_origin = std::env::var("LANGSIM_API_ORIGIN").unwrap_or_else(|_| "http://127.0.0.1:8000".to_owned());
    thread::spawn(move || {
        let client = reqwest::blocking::Client::builder().timeout(Duration::from_secs(4)).build().ok();
        loop {
            let url = format!("{}/api/engine/threads/{}", api_origin.trim_end_matches('/'), thread_id);
            let update = client.as_ref()
                .and_then(|client| client.get(&url).send().ok())
                .and_then(|response| response.error_for_status().ok())
                .and_then(|response| response.json::<WorkflowSnapshot>().ok())
                .map(BackendUpdate::Snapshot)
                .unwrap_or(BackendUpdate::Unavailable);
            if sender.send(update).is_err() { break; }
            thread::sleep(Duration::from_secs(2));
        }
    });
    commands.insert_resource(BackendFeed { receiver: Some(Mutex::new(receiver)) });
}

fn poll_backend_updates(feed: Res<BackendFeed>, mut view: ResMut<WorkflowView>) {
    let Some(receiver) = &feed.receiver else { return; };
    let Ok(receiver) = receiver.lock() else { return; };
    while let Ok(update) = receiver.try_recv() {
        match update {
            BackendUpdate::Snapshot(snapshot) => {
                view.api_connected = true;
                view.current_node = snapshot.current_node.clone();
                view.checkpoint_number = snapshot.checkpoint_number;
                view.paused_for_approval = snapshot.awaiting_approval;
                view.active = match snapshot.current_node.as_str() {
                    "triage" | "app_owner_gate" | "start" => AgentRole::Triage,
                    "architecture_review" | "remediation" | "architect_gate" => AgentRole::Security,
                    "coding_orchestrator" | "repo_explorer" | "coder" => AgentRole::Coder,
                    "verifier" | "shell_gate" | "scope_guard" | "tech_lead_gate" => AgentRole::Verifier,
                    _ => AgentRole::Release,
                };
            }
            BackendUpdate::Unavailable => view.api_connected = false,
        }
    }
}

fn update_agent_status(view: Res<WorkflowView>, mut agents: Query<(&AgentRoleComponent, &mut AgentStatus)>) {
    let in_parallel_review = view.current_node == "architecture_review" && view.api_connected;
    for (role, mut status) in &mut agents {
        let active = role.0 == view.active || (in_parallel_review && matches!(role.0, AgentRole::Privacy | AgentRole::Security | AgentRole::Infrastructure));
        *status = if active {
            if view.paused_for_approval { AgentStatus::Approval } else { AgentStatus::Working }
        } else {
            AgentStatus::Waiting
        };
    }
}

fn setup_office(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    commands.spawn((
        Camera3d::default(),
        Transform::from_xyz(9.0, 10.5, 14.0).looking_at(Vec3::new(0.0, 0.7, 0.0), Vec3::Y),
    ));
    commands.spawn((
        DirectionalLight {
            illuminance: 12_000.0,
            shadows_enabled: true,
            ..default()
        },
        Transform::from_xyz(-4.0, 9.0, 5.0).looking_at(Vec3::ZERO, Vec3::Y),
    ));

    let floor_material = materials.add(Color::srgb(0.075, 0.105, 0.15));
    commands.spawn((
        Mesh3d(meshes.add(Plane3d::default().mesh().size(18.0, 12.0))),
        MeshMaterial3d(floor_material),
        Transform::from_xyz(0.0, -0.04, 0.0),
    ));

    // Shared wall-free floor plan: review room on the left, engineering desks on the right.
    spawn_desk(&mut commands, &mut meshes, &mut materials, Vec3::new(-3.0, 0.0, -1.0), Color::srgb(0.12, 0.24, 0.34));
    spawn_desk(&mut commands, &mut meshes, &mut materials, Vec3::new(2.7, 0.0, -1.0), Color::srgb(0.13, 0.2, 0.31));
    spawn_desk(&mut commands, &mut meshes, &mut materials, Vec3::new(2.7, 0.0, 2.2), Color::srgb(0.13, 0.2, 0.31));

    let agents = [
        (AgentRole::Triage, "Triage", Vec3::new(-4.3, 0.45, -1.0), Color::srgb(0.12, 0.72, 0.83)),
        (AgentRole::Privacy, "Privacy", Vec3::new(-2.1, 0.45, -1.0), Color::srgb(0.48, 0.48, 0.96)),
        (AgentRole::Security, "Security", Vec3::new(-4.3, 0.45, 1.0), Color::srgb(0.95, 0.39, 0.38)),
        (AgentRole::Infrastructure, "Infra", Vec3::new(-2.1, 0.45, 1.0), Color::srgb(0.95, 0.64, 0.27)),
        (AgentRole::Coder, "Coder", Vec3::new(1.6, 0.45, -1.0), Color::srgb(0.26, 0.79, 0.56)),
        (AgentRole::Verifier, "Verifier", Vec3::new(3.8, 0.45, -1.0), Color::srgb(0.27, 0.62, 0.95)),
        (AgentRole::Release, "Release", Vec3::new(2.7, 0.45, 2.2), Color::srgb(0.69, 0.48, 0.91)),
    ];

    for (role, _label, position, color) in agents {
        let material = materials.add(StandardMaterial {
            base_color: color,
            metallic: 0.08,
            perceptual_roughness: 0.36,
            ..default()
        });
        commands.spawn((
            Name::new(format!("{_label} agent")),
            AgentRoleComponent(role),
            AgentStatus::Waiting,
            Mesh3d(meshes.add(Capsule3d::new(0.24, 0.58))),
            MeshMaterial3d(material),
            Transform::from_translation(position),
        ));
    }

    // A shared collaboration table anchors the people-in-the-loop gates.
    let table_material = materials.add(Color::srgb(0.24, 0.3, 0.39));
    commands.spawn((
        Mesh3d(meshes.add(Cuboid::new(2.5, 0.18, 1.0))),
        MeshMaterial3d(table_material),
        Transform::from_xyz(0.0, 0.72, 3.5),
    ));
}

#[derive(Component)]
struct AgentRoleComponent(AgentRole);

fn spawn_desk(
    commands: &mut Commands,
    meshes: &mut ResMut<Assets<Mesh>>,
    materials: &mut ResMut<Assets<StandardMaterial>>,
    position: Vec3,
    color: Color,
) {
    let material = materials.add(color);
    commands.spawn((
        Name::new("Agent workstation"),
        Mesh3d(meshes.add(Cuboid::new(4.3, 0.16, 1.25))),
        MeshMaterial3d(material.clone()),
        Transform::from_translation(position),
    ));
    let leg_material = materials.add(Color::srgb(0.14, 0.18, 0.24));
    for x in [-1.75, 1.75] {
        for z in [-0.44, 0.44] {
            commands.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.12, 0.85, 0.12))),
                MeshMaterial3d(leg_material.clone()),
                Transform::from_xyz(position.x + x, 0.4, position.z + z),
            ));
        }
    }
}

fn rotate_office(time: Res<Time>, mut query: Query<(&AgentRoleComponent, &mut Transform)>) {
    for (role, mut transform) in &mut query {
        let phase = match role.0 {
            AgentRole::Triage => 0.0,
            AgentRole::Privacy => 0.5,
            AgentRole::Security => 1.0,
            AgentRole::Infrastructure => 1.5,
            AgentRole::Coder => 2.0,
            AgentRole::Verifier => 2.5,
            AgentRole::Release => 3.0,
        };
        transform.translation.y = 0.45 + (time.elapsed_secs() * 1.8 + phase).sin() * 0.035;
    }
}

fn keyboard_controls(keys: Res<ButtonInput<KeyCode>>, mut view: ResMut<WorkflowView>) {
    if keys.just_pressed(KeyCode::Space) {
        view.paused_for_approval = !view.paused_for_approval;
    }
    if keys.just_pressed(KeyCode::Digit1) { view.active = AgentRole::Triage; }
    if keys.just_pressed(KeyCode::Digit2) { view.active = AgentRole::Privacy; }
    if keys.just_pressed(KeyCode::Digit3) { view.active = AgentRole::Security; }
    if keys.just_pressed(KeyCode::Digit4) { view.active = AgentRole::Infrastructure; }
    if keys.just_pressed(KeyCode::Digit5) { view.active = AgentRole::Coder; }
    if keys.just_pressed(KeyCode::Digit6) { view.active = AgentRole::Verifier; }
    if keys.just_pressed(KeyCode::Digit7) { view.active = AgentRole::Release; }
}

fn show_status_in_title(view: Res<WorkflowView>, mut windows: Query<&mut Window>) {
    if !view.is_changed() { return; }
    let label = match view.active {
        AgentRole::Triage => "Triage",
        AgentRole::Privacy => "Privacy",
        AgentRole::Security => "Security",
        AgentRole::Infrastructure => "Infrastructure",
        AgentRole::Coder => "Implementation",
        AgentRole::Verifier => "Verification",
        AgentRole::Release => "Release",
    };
    if let Ok(mut window) = windows.single_mut() {
        let connection = if view.api_connected { "API connected" } else { "API offline" };
        let gate = if view.paused_for_approval { " · HITL approval" } else { "" };
        window.title = format!(
            "LangSim · Agent Office · {connection}{gate} · {} · ckpt {} · {label}",
            view.current_node,
            view.checkpoint_number,
        );
    }
}
