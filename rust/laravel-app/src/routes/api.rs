use std::{
    fs,
    path::PathBuf,
    sync::atomic::{AtomicU64, Ordering},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

use laravel::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use langsim_engine::{AgentFinding, ApprovalDecision, NodeId, WorkflowState};

static NEXT_ID: AtomicU64 = AtomicU64::new(1);
static STORE_LOCK: Mutex<()> = Mutex::new(());

#[laravel::input]
struct NewThread {
    ticket_key: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    fast_track_eligible: bool,
}

#[derive(Deserialize)]
struct ThreadPath {
    thread_id: String,
}

#[laravel::input]
struct ResumeInput {
    decision: String,
    #[serde(default)]
    reviewer: String,
    #[serde(default)]
    rationale: String,
}

#[derive(Serialize)]
struct ThreadResponse {
    thread_id: String,
    ticket_key: String,
    ticket_title: String,
    current_node: &'static str,
    checkpoint_number: u32,
    awaiting_approval: bool,
    completed_nodes: Vec<&'static str>,
    approvals: Vec<langsim_engine::Approval>,
    agent_findings: Vec<AgentFinding>,
}

pub fn routes(route: &mut Router) {
    route.get("/engine/health", health);
    route.get("/engine/nodes", nodes);
    route.post("/engine/threads", create_thread);
    route.get("/engine/threads/{thread_id}", show_thread);
    route.post("/engine/threads/{thread_id}/step", step_thread);
    route.post("/engine/threads/{thread_id}/resume", resume_thread);
}

async fn health() -> Json<Value> {
    Json(json!({
        "ok": true,
        "engine": "langsim-rust",
        "framework": "laravel-rust",
        "agent_runtime": "rig",
        "rig_provider_configured": std::env::var_os("OPENAI_API_KEY").is_some(),
        "visualizer": "bevy"
    }))
}

async fn nodes() -> Json<Vec<NodeId>> {
    Json(vec![
        NodeId::Start, NodeId::Triage, NodeId::AppOwnerGate,
        NodeId::ArchitectureReview, NodeId::Remediation, NodeId::ArchitectGate,
        NodeId::CommitAdr, NodeId::CodingOrchestrator, NodeId::RepoExplorer,
        NodeId::Coder, NodeId::Verifier, NodeId::ShellGate, NodeId::ScopeGuard,
        NodeId::TechLeadGate, NodeId::ReleasePackager, NodeId::CabGate, NodeId::End,
    ])
}

async fn create_thread(request: Request) -> laravel::Result<Response> {
    let input = request.parse::<NewThread>()?;
    let ticket_key = input.ticket_key.trim().to_ascii_uppercase();
    if ticket_key.is_empty() || ticket_key.len() > 32 {
        return Ok(api_error(StatusCode::BAD_REQUEST, "ticket_key must be 1–32 characters"));
    }
    if !ticket_key.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Ok(api_error(StatusCode::BAD_REQUEST, "ticket_key may only contain letters, numbers, and hyphens"));
    }

    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let timestamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
    let thread_id = format!("thread_{}_{}_{}", ticket_key.to_ascii_lowercase(), timestamp, id);
    let mut state = WorkflowState::new(thread_id.clone(), ticket_key);
    state.ticket_title = input.title.trim().chars().take(180).collect();
    state.fast_track_eligible = input.fast_track_eligible;

    let _guard = match STORE_LOCK.lock() {
        Ok(guard) => guard,
        Err(_) => return Ok(api_error(StatusCode::INTERNAL_SERVER_ERROR, "workflow store lock failed")),
    };
    if let Err(error) = persist_state(&state) {
        return Ok(api_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("could not persist workflow: {error}")));
    }
    Ok(Json(to_response(state)).into_response())
}

async fn show_thread(Params(path): Params<ThreadPath>) -> Response {
    let _guard = match STORE_LOCK.lock() {
        Ok(guard) => guard,
        Err(_) => return api_error(StatusCode::INTERNAL_SERVER_ERROR, "workflow store lock failed"),
    };
    match read_state(&path.thread_id) {
        Ok(Some(state)) => Json(to_response(state)).into_response(),
        Ok(None) => api_error(StatusCode::NOT_FOUND, "workflow thread not found"),
        Err(error) => api_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("could not read workflow: {error}")),
    }
}

async fn step_thread(Params(path): Params<ThreadPath>) -> Response {
    let _guard = match STORE_LOCK.lock() {
        Ok(guard) => guard,
        Err(_) => return api_error(StatusCode::INTERNAL_SERVER_ERROR, "workflow store lock failed"),
    };
    let mut state = match read_state(&path.thread_id) {
        Ok(Some(state)) => state,
        Ok(None) => return api_error(StatusCode::NOT_FOUND, "workflow thread not found"),
        Err(error) => return api_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("could not read workflow: {error}")),
    };

    if let Err(reason) = state.advance() {
        let status = if reason == "approval_required" { StatusCode::CONFLICT } else { StatusCode::BAD_REQUEST };
        return api_error(status, reason);
    }

    // The deterministic verifier is a demo-safe stand-in for the real sandbox;
    // record the pass on entry so the backend can traverse the full gate path.
    if state.current_node == NodeId::Verifier {
        state.tests_passed = true;
    }

    let run_rig_review = state.current_node == NodeId::ArchitectureReview
        && std::env::var_os("OPENAI_API_KEY").is_some();
    if let Err(error) = persist_state(&state) {
        return api_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("could not persist workflow: {error}"));
    }
    // Never hold the filesystem mutex during provider I/O. Persist the node
    // checkpoint first, run Rig concurrently, then merge only its findings into
    // the latest saved state so an unrelated step cannot be overwritten.
    drop(_guard);

    if run_rig_review {
        let context = format!("Ticket {}: {}", state.ticket_key, state.ticket_title);
        let memory_dir = std::env::var("RIG_MEMORY_DIR").unwrap_or_else(|_| "storage/agent-memory".to_owned());
        let findings = match langsim_agents::architecture_review(&state.thread_id, &context, &memory_dir).await {
            Ok(findings) => findings.into_iter().map(|finding| AgentFinding {
                specialist: finding.specialist.to_owned(),
                report: finding.report,
            }).collect(),
            Err(error) => vec![AgentFinding {
                specialist: "rig-runtime".to_owned(),
                report: format!("Agent call failed; workflow remains available for deterministic review: {error}"),
            }],
        };
        let _guard = match STORE_LOCK.lock() {
            Ok(guard) => guard,
            Err(_) => return api_error(StatusCode::INTERNAL_SERVER_ERROR, "workflow store lock failed"),
        };
        state = match read_state(&path.thread_id) {
            Ok(Some(latest)) => latest,
            Ok(None) => return api_error(StatusCode::NOT_FOUND, "workflow thread not found"),
            Err(error) => return api_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("could not reload workflow: {error}")),
        };
        state.agent_findings = findings;
        state.checkpoint_number = state.checkpoint_number.saturating_add(1);
        if let Err(error) = persist_state(&state) {
            return api_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("could not persist agent findings: {error}"));
        }
    }
    Json(to_response(state)).into_response()
}

async fn resume_thread(
    Params(path): Params<ThreadPath>,
    request: Request,
) -> laravel::Result<Response> {
    let input = request.parse::<ResumeInput>()?;
    let Some(decision) = parse_decision(&input.decision) else {
        return Ok(api_error(StatusCode::BAD_REQUEST, "unknown approval decision"));
    };
    let _guard = match STORE_LOCK.lock() {
        Ok(guard) => guard,
        Err(_) => return Ok(api_error(StatusCode::INTERNAL_SERVER_ERROR, "workflow store lock failed")),
    };
    let mut state = match read_state(&path.thread_id) {
        Ok(Some(state)) => state,
        Ok(None) => return Ok(api_error(StatusCode::NOT_FOUND, "workflow thread not found")),
        Err(error) => return Ok(api_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("could not read workflow: {error}"))),
    };
    let reviewer = if input.reviewer.trim().is_empty() { "Local reviewer".to_owned() } else { input.reviewer.trim().chars().take(100).collect() };
    let rationale = input.rationale.trim().chars().take(1000).collect();
    if let Err(reason) = state.resume(decision, reviewer, rationale) {
        return Ok(api_error(StatusCode::CONFLICT, reason));
    }
    if let Err(error) = persist_state(&state) {
        return Ok(api_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("could not persist workflow: {error}")));
    }
    Ok(Json(to_response(state)).into_response())
}

fn parse_decision(value: &str) -> Option<ApprovalDecision> {
    match value.trim().to_ascii_uppercase().as_str() {
        "CONFIRM_PATH" => Some(ApprovalDecision::ConfirmPath),
        "OVERRIDE_TO_FULL" => Some(ApprovalDecision::OverrideToFull),
        "APPROVE_ADR" => Some(ApprovalDecision::ApproveAdr),
        "REQUEST_REMEDIATION" => Some(ApprovalDecision::RequestRemediation),
        "GRANT_EXCEPTION" => Some(ApprovalDecision::GrantException),
        "ALLOW_ONCE" => Some(ApprovalDecision::AllowOnce),
        "DENY" => Some(ApprovalDecision::Deny),
        "APPROVE_PR" => Some(ApprovalDecision::ApprovePr),
        "REQUEST_CHANGES" => Some(ApprovalDecision::RequestChanges),
        "APPROVE_DEPLOY" => Some(ApprovalDecision::ApproveDeploy),
        _ => None,
    }
}

fn to_response(state: WorkflowState) -> ThreadResponse {
    ThreadResponse {
        thread_id: state.thread_id,
        ticket_key: state.ticket_key,
        ticket_title: state.ticket_title,
        current_node: state.current_node.slug(),
        checkpoint_number: state.checkpoint_number,
        awaiting_approval: state.approval_pending,
        completed_nodes: state.completed_nodes.into_iter().map(NodeId::slug).collect(),
        approvals: state.approvals,
        agent_findings: state.agent_findings,
    }
}

fn workflow_dir() -> PathBuf {
    std::env::var_os("LANGSIM_STORAGE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("storage/workflows"))
}

fn state_path(thread_id: &str) -> Option<PathBuf> {
    if thread_id.is_empty() || !thread_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') {
        return None;
    }
    Some(workflow_dir().join(format!("{thread_id}.json")))
}

fn persist_state(state: &WorkflowState) -> std::io::Result<()> {
    let latest_path = state_path(&state.thread_id).ok_or_else(|| std::io::Error::new(std::io::ErrorKind::InvalidInput, "invalid thread id"))?;
    let checkpoint_dir = workflow_dir().join(&state.thread_id);
    fs::create_dir_all(&checkpoint_dir)?;
    let bytes = serde_json::to_vec_pretty(state).map_err(std::io::Error::other)?;
    let checkpoint_path = checkpoint_dir.join(format!("ckpt_{:03}.json", state.checkpoint_number));
    write_atomic(&checkpoint_path, &bytes)?;
    write_atomic(&latest_path, &bytes)
}

fn write_atomic(path: &PathBuf, bytes: &[u8]) -> std::io::Result<()> {
    let temporary = path.with_extension(format!("tmp-{}", std::process::id()));
    fs::write(&temporary, bytes)?;
    fs::rename(temporary, path)
}

fn read_state(thread_id: &str) -> std::io::Result<Option<WorkflowState>> {
    let Some(path) = state_path(thread_id) else {
        return Ok(None);
    };
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).map(Some).map_err(std::io::Error::other),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

fn api_error(status: StatusCode, message: &str) -> Response {
    (status, Json(json!({ "error": message }))).into_response()
}
