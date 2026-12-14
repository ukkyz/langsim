//! Framework-independent workflow contract for the LangSim SDLC engine.
//!
//! This is the first parity slice of `src/engine/sdlcStateMachine.ts`:
//! stable node identifiers, resumable state, and deterministic edge selection.
//! Side effects (LLM calls, file artifacts, audit traces, and checkpoint storage)
//! belong in the application/agent layers and are being ported separately.

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum NodeId {
    Start,
    Triage,
    AppOwnerGate,
    ArchitectureReview,
    Remediation,
    ArchitectGate,
    CommitAdr,
    CodingOrchestrator,
    RepoExplorer,
    Coder,
    Verifier,
    ShellGate,
    ScopeGuard,
    TechLeadGate,
    ReleasePackager,
    CabGate,
    End,
}

impl NodeId {
    pub fn slug(self) -> &'static str {
        match self {
            Self::Start => "start",
            Self::Triage => "triage",
            Self::AppOwnerGate => "app_owner_gate",
            Self::ArchitectureReview => "architecture_review",
            Self::Remediation => "remediation",
            Self::ArchitectGate => "architect_gate",
            Self::CommitAdr => "commit_adr",
            Self::CodingOrchestrator => "coding_orchestrator",
            Self::RepoExplorer => "repo_explorer",
            Self::Coder => "coder",
            Self::Verifier => "verifier",
            Self::ShellGate => "shell_gate",
            Self::ScopeGuard => "scope_guard",
            Self::TechLeadGate => "tech_lead_gate",
            Self::ReleasePackager => "release_packager",
            Self::CabGate => "cab_gate",
            Self::End => "end",
        }
    }

    pub fn is_gate(self) -> bool {
        matches!(self, Self::AppOwnerGate | Self::ArchitectGate | Self::ShellGate | Self::TechLeadGate | Self::CabGate)
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ApprovalDecision {
    ConfirmPath,
    OverrideToFull,
    ApproveAdr,
    RequestRemediation,
    GrantException,
    AllowOnce,
    Deny,
    ApprovePr,
    RequestChanges,
    ApproveDeploy,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct AgentFinding {
    pub specialist: String,
    pub report: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct Approval {
    pub gate: NodeId,
    pub decision: ApprovalDecision,
    pub reviewer: String,
    pub rationale: String,
}

/// Durable, serializable engine state. IDs and booleans intentionally map to
/// concepts already used by the TypeScript engine, so the UI can migrate in slices.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct WorkflowState {
    pub thread_id: String,
    pub ticket_key: String,
    #[serde(default)]
    pub ticket_title: String,
    pub current_node: NodeId,
    #[serde(default)]
    pub approval_pending: bool,
    #[serde(default)]
    pub checkpoint_number: u32,
    pub fast_track_eligible: bool,
    pub scope_escalated: bool,
    pub tests_passed: bool,
    pub shell_command_approved: bool,
    pub self_healing_attempts: u8,
    pub approvals: Vec<Approval>,
    #[serde(default)]
    pub agent_findings: Vec<AgentFinding>,
    pub completed_nodes: Vec<NodeId>,
    pub skipped_nodes: Vec<NodeId>,
}

impl WorkflowState {
    pub fn new(thread_id: impl Into<String>, ticket_key: impl Into<String>) -> Self {
        Self {
            thread_id: thread_id.into(),
            ticket_key: ticket_key.into(),
            ticket_title: String::new(),
            current_node: NodeId::Start,
            approval_pending: false,
            checkpoint_number: 0,
            fast_track_eligible: false,
            scope_escalated: false,
            tests_passed: false,
            shell_command_approved: false,
            self_healing_attempts: 0,
            approvals: Vec::new(),
            agent_findings: Vec::new(),
            completed_nodes: Vec::new(),
            skipped_nodes: Vec::new(),
        }
    }

    /// Resolve the next graph node using the same routing decisions as the TS engine.
    /// A caller must persist the returned state as a checkpoint before doing external work.
    pub fn next_node(&self) -> NodeId {
        let last_decision = self.approvals.last().map(|a| a.decision);
        match self.current_node {
            NodeId::Start => NodeId::Triage,
            NodeId::Triage => NodeId::AppOwnerGate,
            NodeId::AppOwnerGate => {
                if self.fast_track_eligible { NodeId::CodingOrchestrator } else { NodeId::ArchitectureReview }
            }
            NodeId::ArchitectureReview => NodeId::ArchitectGate,
            NodeId::Remediation => NodeId::ArchitectureReview,
            NodeId::ArchitectGate => {
                if last_decision == Some(ApprovalDecision::RequestRemediation) {
                    NodeId::Remediation
                } else {
                    NodeId::CommitAdr
                }
            }
            NodeId::CommitAdr => {
                if self.scope_escalated && self.completed_nodes.contains(&NodeId::ScopeGuard) {
                    NodeId::TechLeadGate
                } else {
                    NodeId::CodingOrchestrator
                }
            }
            NodeId::CodingOrchestrator => NodeId::RepoExplorer,
            NodeId::RepoExplorer => NodeId::Coder,
            NodeId::Coder => NodeId::Verifier,
            NodeId::Verifier => {
                if !self.tests_passed {
                    NodeId::Coder
                } else {
                    NodeId::ScopeGuard
                }
            }
            NodeId::ShellGate => {
                if self.shell_command_approved { NodeId::Verifier } else { NodeId::Coder }
            }
            NodeId::ScopeGuard => {
                if self.scope_escalated && !self.completed_nodes.contains(&NodeId::CommitAdr) {
                    NodeId::ArchitectureReview
                } else {
                    NodeId::TechLeadGate
                }
            }
            NodeId::TechLeadGate => {
                if last_decision == Some(ApprovalDecision::RequestChanges) { NodeId::Coder } else { NodeId::ReleasePackager }
            }
            NodeId::ReleasePackager => NodeId::CabGate,
            NodeId::CabGate => NodeId::End,
            NodeId::End => NodeId::End,
        }
    }

    /// Advance one graph edge. Human gates must be resumed explicitly.
    pub fn advance(&mut self) -> Result<NodeId, &'static str> {
        if self.current_node.is_gate() && self.approval_pending {
            return Err("approval_required");
        }
        if self.current_node == NodeId::End {
            return Ok(NodeId::End);
        }
        let finished = self.current_node;
        let next = self.next_node();
        if !self.completed_nodes.contains(&finished) {
            self.completed_nodes.push(finished);
        }
        self.current_node = next;
        self.approval_pending = next.is_gate();
        self.checkpoint_number += 1;
        Ok(next)
    }

    /// Apply a human decision to the active approval gate. Decisions are
    /// validated against the gate here, before they can change routing state.
    pub fn resume(&mut self, decision: ApprovalDecision, reviewer: String, rationale: String) -> Result<(), &'static str> {
        if !self.current_node.is_gate() || !self.approval_pending {
            return Err("no_pending_approval");
        }
        let allowed = match self.current_node {
            NodeId::AppOwnerGate => matches!(decision, ApprovalDecision::ConfirmPath | ApprovalDecision::OverrideToFull),
            NodeId::ArchitectGate => matches!(decision, ApprovalDecision::ApproveAdr | ApprovalDecision::RequestRemediation | ApprovalDecision::GrantException),
            NodeId::ShellGate => matches!(decision, ApprovalDecision::AllowOnce | ApprovalDecision::Deny),
            NodeId::TechLeadGate => matches!(decision, ApprovalDecision::ApprovePr | ApprovalDecision::RequestChanges),
            NodeId::CabGate => decision == ApprovalDecision::ApproveDeploy,
            _ => false,
        };
        if !allowed {
            return Err("decision_not_allowed");
        }

        let gate = self.current_node;
        if gate == NodeId::AppOwnerGate && decision == ApprovalDecision::OverrideToFull {
            self.fast_track_eligible = false;
        }
        if gate == NodeId::ShellGate {
            self.shell_command_approved = decision == ApprovalDecision::AllowOnce;
        }
        if gate == NodeId::TechLeadGate && decision == ApprovalDecision::RequestChanges {
            self.tests_passed = false;
            self.self_healing_attempts = self.self_healing_attempts.saturating_add(1);
        }
        self.approvals.push(Approval { gate, decision, reviewer, rationale });
        self.approval_pending = false;
        if !self.completed_nodes.contains(&gate) {
            self.completed_nodes.push(gate);
        }
        self.checkpoint_number += 1;
        Ok(())
    }

    /// Record a human decision in the durable state.
    pub fn record_approval(&mut self, approval: Approval) {
        self.approvals.push(approval);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_path_runs_full_governance() {
        let mut state = WorkflowState::new("thread-1", "PAY-481");
        assert_eq!(state.next_node(), NodeId::Triage);
        state.current_node = NodeId::AppOwnerGate;
        assert_eq!(state.next_node(), NodeId::ArchitectureReview);
    }

    #[test]
    fn fast_track_skips_architecture_panel() {
        let mut state = WorkflowState::new("thread-2", "UI-100");
        state.current_node = NodeId::AppOwnerGate;
        state.fast_track_eligible = true;
        assert_eq!(state.next_node(), NodeId::CodingOrchestrator);
    }

    #[test]
    fn architect_remediation_loops_back_through_review() {
        let mut state = WorkflowState::new("thread-3", "SEC-42");
        state.current_node = NodeId::ArchitectGate;
        state.record_approval(Approval {
            gate: NodeId::ArchitectGate,
            decision: ApprovalDecision::RequestRemediation,
            reviewer: "InfoSec".into(),
            rationale: "Add a threat-model control".into(),
        });
        assert_eq!(state.next_node(), NodeId::Remediation);
        state.current_node = NodeId::Remediation;
        assert_eq!(state.next_node(), NodeId::ArchitectureReview);
    }

    #[test]
    fn verifier_retries_coder_until_tests_pass() {
        let mut state = WorkflowState::new("thread-4", "API-204");
        state.current_node = NodeId::Verifier;
        assert_eq!(state.next_node(), NodeId::Coder);
        state.tests_passed = true;
        assert_eq!(state.next_node(), NodeId::ScopeGuard);
    }

    #[test]
    fn advancing_stops_at_an_approval_gate_until_valid_resume() {
        let mut state = WorkflowState::new("thread-approval", "PAY-481");
        assert_eq!(state.advance().unwrap(), NodeId::Triage);
        assert_eq!(state.advance().unwrap(), NodeId::AppOwnerGate);
        assert_eq!(state.advance(), Err("approval_required"));
        assert!(state.resume(ApprovalDecision::ApproveAdr, "reviewer".into(), "ok".into()).is_err());
        state.resume(ApprovalDecision::ConfirmPath, "owner".into(), "route approved".into()).unwrap();
        assert_eq!(state.advance().unwrap(), NodeId::ArchitectureReview);
        assert_eq!(state.checkpoint_number, 4);
    }

    #[test]
    fn remediation_reopens_architect_gate_for_a_second_decision() {
        let mut state = WorkflowState::new("thread-repeat-gate", "SEC-42");
        state.current_node = NodeId::ArchitectGate;
        state.approval_pending = true;
        state.resume(ApprovalDecision::RequestRemediation, "InfoSec".into(), "Revise control".into()).unwrap();
        assert_eq!(state.advance().unwrap(), NodeId::Remediation);
        assert_eq!(state.advance().unwrap(), NodeId::ArchitectureReview);
        assert_eq!(state.advance().unwrap(), NodeId::ArchitectGate);
        assert!(state.approval_pending);
        assert!(state.resume(ApprovalDecision::ApproveAdr, "Architect".into(), "Approved".into()).is_ok());
    }

    #[test]
    fn state_round_trips_as_json_for_checkpoints() {
        let state = WorkflowState::new("thread-5", "OPS-5");
        let encoded = serde_json::to_string(&state).unwrap();
        let decoded: WorkflowState = serde_json::from_str(&encoded).unwrap();
        assert_eq!(decoded, state);
    }
}
