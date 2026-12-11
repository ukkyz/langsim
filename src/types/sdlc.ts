export type StackLayer =
  | 'Layer 1: LangChain'
  | 'Layer 2: LangGraph'
  | 'Layer 3: DeepAgents'
  | 'Cross-Cutting: LangSmith';

export type ChangeType =
  | 'NEW_APP'
  | 'ENHANCEMENT'
  | 'BUG_FIX'
  | 'EMERGENCY_HOTFIX';

export type RiskTier = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type GraphNodeId =
  | 'START'
  | 'node_1_triage'
  | 'gate_1_app_owner'
  | 'node_2_arch_review'
  | 'node_2b_remediation'
  | 'gate_2_architect'
  | 'node_2c_commit_adr'
  | 'sub_orchestrator'
  | 'sub_repo_explorer'
  | 'sub_coder'
  | 'sub_verifier'
  | 'sub_shell_gate'
  | 'sub_scope_guard'
  | 'gate_3_tech_lead'
  | 'node_4_release_pack'
  | 'gate_4_cab'
  | 'END';

export type ScenarioId =
  | 'scenario_a_portal'
  | 'scenario_b_invoice_fix'
  | 'scenario_c_disguised_auth'
  | 'scenario_d_prisma_migration'
  | 'custom_jira';

export interface RiskTriggers {
  touchesPiiOrRegulatedData: boolean;
  modifiesAuthOrAccessControl: boolean;
  introducesExternalIntegration: boolean;
  altersCoreInfrastructureOrSchema: boolean;
}

export interface TodoItem {
  id: string;
  label: string;
  owner: string;
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
}

export interface VirtualFile {
  path: string;
  title: string;
  language: 'markdown' | 'diff' | 'json' | 'log';
  content: string;
  updatedAt: string;
  commitSha?: string;
}

export interface ApprovalRecord {
  gate: string;
  decision: string;
  reviewerId: string;
  rationale: string;
  timestamp: string;
}

export interface SdlcGraphState {
  threadId: string;
  scenarioId: ScenarioId;
  ticketKey: string;
  ticketTitle: string;
  ticketDescription: string;
  requester: string;
  targetFiles: string[];
  classifiedChangeType: ChangeType | null;
  riskTier: RiskTier | null;
  riskTriggers: RiskTriggers;
  fastTrackEligible: boolean;
  scopeEscalated: boolean;
  revisionCount: number;
  exceptionGranted: boolean;
  exceptionRationale: string | null;
  adrPath: string | null;
  adrCommitSha: string | null;
  prDiffSha: string | null;
  sastPassed: boolean;
  testsPassed: boolean;
  selfHealingAttempts: number;
  shellCommandApproved: boolean;
  serviceNowCrId: string | null;
  langSmithAuditUrl: string | null;
  approvals: ApprovalRecord[];
  todos: TodoItem[];
  currentNode: GraphNodeId;
  completedNodes: GraphNodeId[];
  skippedNodes: GraphNodeId[];
}

export interface InterruptActionOption {
  id: string;
  label: string;
  variant: 'primary' | 'secondary' | 'warning' | 'danger';
  resumeValue: string;
}

export interface InterruptPayload {
  interruptId: string;
  gateNodeId: GraphNodeId;
  gateTitle: string;
  layer: StackLayer;
  reviewerRole: string;
  summary: string;
  payloadJson: Record<string, unknown>;
  actions: InterruptActionOption[];
  defaultNotes: string;
}

export interface ExecutionLogEntry {
  id: string;
  timestamp: string;
  nodeId: GraphNodeId;
  nodeLabel: string;
  layer: StackLayer;
  agentName: string;
  level: 'info' | 'reasoning' | 'tool' | 'warning' | 'error' | 'success' | 'interrupt';
  message: string;
  detail?: string;
  endpointUsed?: string;
  modelUsed?: string;
  latencyMs?: number;
  tokens?: number;
}

export interface CheckpointSnapshot {
  checkpointId: string;
  stepNumber: number;
  nodeId: GraphNodeId;
  nodeLabel: string;
  timestamp: string;
  status: 'completed' | 'interrupted' | 'resumed';
  stateSnapshot: SdlcGraphState;
  filesSnapshot: VirtualFile[];
}

export interface TraceSpan {
  spanId: string;
  parentSpanId: string | null;
  name: string;
  nodeId: GraphNodeId;
  layer: StackLayer;
  runType: 'chain' | 'llm' | 'tool' | 'graph' | 'subgraph' | 'interrupt';
  status: 'running' | 'success' | 'paused' | 'error';
  startTimeMs: number;
  durationMs: number;
  tokensIn: number;
  tokensOut: number;
  endpoint: string;
  model: string;
  metadata?: Record<string, string | number | boolean>;
}

export type AgentGroupKey =
  | 'triage'
  | 'architecture'
  | 'coding'
  | 'release';

export type AiExecutionMode = 'deterministic' | 'gemini_server' | 'custom_endpoint';

export type EndpointProtocol = 'gemini-proxy' | 'openai-compatible' | 'langserve';

export interface AgentEndpointOverride {
  enabled: boolean;
  endpointUrl: string;
  protocol: EndpointProtocol;
  model: string;
  directBrowserFetch: boolean;
}

export interface AiEndpointConfig {
  mode: AiExecutionMode;
  defaultEndpointUrl: string;
  defaultProtocol: EndpointProtocol;
  defaultModel: string;
  directBrowserFetch: boolean;
  overrides: Record<AgentGroupKey, AgentEndpointOverride>;
}

export interface CustomJiraInput {
  ticketKey: string;
  title: string;
  description: string;
  requester: string;
  targetFiles: string[];
  suspectedTriggers: RiskTriggers;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  shortLabel: string;
  title: string;
  badgeText: string;
  ticketKey: string;
  ticketTitle: string;
  ticketDescription: string;
  requester: string;
  targetFiles: string[];
  initialChangeType: ChangeType;
  riskTier: RiskTier;
  riskTriggers: RiskTriggers;
  fastTrackEligible: boolean;
  requiresShellGate: boolean;
  triggersScopeEscalation: boolean;
  highlights: string[];
}
