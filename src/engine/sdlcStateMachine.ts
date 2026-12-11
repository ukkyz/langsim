import {
  buildAdrDraft,
  buildComplianceGapReport,
  buildScopedDiff,
  buildServiceNowCr,
  SCENARIO_PRESETS,
} from '../data/scenarios';
import {
  AgentGroupKey,
  AiEndpointConfig,
  ChangeType,
  CheckpointSnapshot,
  CustomJiraInput,
  ExecutionLogEntry,
  GraphNodeId,
  InterruptPayload,
  RiskTier,
  ScenarioDefinition,
  SdlcGraphState,
  StackLayer,
  TraceSpan,
  VirtualFile,
} from '../types/sdlc';
import { invokeConfiguredAiEndpoint, resolveAgentEndpoint } from './aiClient';

export interface EngineBundle {
  state: SdlcGraphState;
  files: VirtualFile[];
  logs: ExecutionLogEntry[];
  checkpoints: CheckpointSnapshot[];
  traces: TraceSpan[];
  activeInterrupt: InterruptPayload | null;
  scenarioMeta: ScenarioDefinition;
  selfHealingEnabled: boolean;
  isFinished: boolean;
}

function nowTimeLabel(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getNodeMetadata(nodeId: GraphNodeId): {
  label: string;
  layer: StackLayer;
  agentGroup: AgentGroupKey;
} {
  switch (nodeId) {
    case 'START':
      return { label: 'Jira Event Trigger', layer: 'Layer 2: LangGraph', agentGroup: 'triage' };
    case 'node_1_triage':
      return { label: 'Node 1: Scope & Risk Triage', layer: 'Layer 1: LangChain', agentGroup: 'triage' };
    case 'gate_1_app_owner':
      return { label: 'HITL Gate 1: App Owner', layer: 'Layer 2: LangGraph', agentGroup: 'triage' };
    case 'node_2_arch_review':
      return { label: 'Node 2: Architecture & Threat Review', layer: 'Layer 3: DeepAgents', agentGroup: 'architecture' };
    case 'node_2b_remediation':
      return { label: 'Node 2b: Remediation Revision', layer: 'Layer 3: DeepAgents', agentGroup: 'architecture' };
    case 'gate_2_architect':
      return { label: 'HITL Gate 2: Architect & InfoSec', layer: 'Layer 2: LangGraph', agentGroup: 'architecture' };
    case 'node_2c_commit_adr':
      return { label: 'Node 2c: Commit Approved ADR', layer: 'Layer 3: DeepAgents', agentGroup: 'architecture' };
    case 'sub_orchestrator':
      return { label: 'Coding Orchestrator (write_todos)', layer: 'Layer 3: DeepAgents', agentGroup: 'coding' };
    case 'sub_repo_explorer':
      return { label: 'Sub-Agent: RepoExplorer', layer: 'Layer 3: DeepAgents', agentGroup: 'coding' };
    case 'sub_coder':
      return { label: 'Sub-Agent: Implementation Coder', layer: 'Layer 3: DeepAgents', agentGroup: 'coding' };
    case 'sub_verifier':
      return { label: 'Sub-Agent: Test, Lint & SAST', layer: 'Cross-Cutting: LangSmith', agentGroup: 'coding' };
    case 'sub_shell_gate':
      return { label: 'Subgraph ShellGate interrupt()', layer: 'Layer 2: LangGraph', agentGroup: 'coding' };
    case 'sub_scope_guard':
      return { label: 'Dynamic ScopeGuard Inspector', layer: 'Layer 2: LangGraph', agentGroup: 'coding' };
    case 'gate_3_tech_lead':
      return { label: 'HITL Gate 3: Tech Lead PR', layer: 'Layer 2: LangGraph', agentGroup: 'coding' };
    case 'node_4_release_pack':
      return { label: 'Node 4: Release Evidence Packager', layer: 'Layer 3: DeepAgents', agentGroup: 'release' };
    case 'gate_4_cab':
      return { label: 'HITL Gate 4: CAB Production', layer: 'Layer 2: LangGraph', agentGroup: 'release' };
    case 'END':
      return { label: 'Production Deployment Authorized', layer: 'Cross-Cutting: LangSmith', agentGroup: 'release' };
  }
}

export function createInitialEngineBundle(
  scenario: ScenarioDefinition,
  selfHealingEnabled = true
): EngineBundle {
  const threadId = `thread_${scenario.ticketKey.toLowerCase()}_${Math.random().toString(36).slice(2, 6)}`;
  const initialState: SdlcGraphState = {
    threadId,
    scenarioId: scenario.id,
    ticketKey: scenario.ticketKey,
    ticketTitle: scenario.ticketTitle,
    ticketDescription: scenario.ticketDescription,
    requester: scenario.requester,
    targetFiles: scenario.targetFiles,
    classifiedChangeType: null,
    riskTier: null,
    riskTriggers: {
      touchesPiiOrRegulatedData: false,
      modifiesAuthOrAccessControl: false,
      introducesExternalIntegration: false,
      altersCoreInfrastructureOrSchema: false,
    },
    fastTrackEligible: false,
    scopeEscalated: false,
    revisionCount: 0,
    exceptionGranted: false,
    exceptionRationale: null,
    adrPath: null,
    adrCommitSha: null,
    prDiffSha: null,
    sastPassed: false,
    testsPassed: false,
    selfHealingAttempts: 0,
    shellCommandApproved: false,
    serviceNowCrId: null,
    langSmithAuditUrl: `https://smith.langchain.com/o/enterprise-sdlc/projects/p/unified-governance/r/${threadId}`,
    approvals: [],
    todos: [],
    currentNode: 'START',
    completedNodes: [],
    skippedNodes: [],
  };

  const rootSpan: TraceSpan = {
    spanId: 'span_root',
    parentSpanId: null,
    name: `LangGraph StateGraph (${scenario.ticketKey})`,
    nodeId: 'START',
    layer: 'Layer 2: LangGraph',
    runType: 'graph',
    status: 'running',
    startTimeMs: 0,
    durationMs: 0,
    tokensIn: 0,
    tokensOut: 0,
    endpoint: 'MemorySaver',
    model: 'state-graph-v2',
  };

  return {
    state: initialState,
    files: [
      {
        path: `/tickets/${scenario.ticketKey}.json`,
        title: `${scenario.ticketKey} Intake`,
        language: 'json',
        updatedAt: new Date().toISOString(),
        content: JSON.stringify(
          {
            ticketKey: scenario.ticketKey,
            title: scenario.ticketTitle,
            requester: scenario.requester,
            targetFiles: scenario.targetFiles,
            description: scenario.ticketDescription,
          },
          null,
          2
        ),
      },
    ],
    logs: [
      {
        id: makeId('log'),
        timestamp: nowTimeLabel(),
        nodeId: 'START',
        nodeLabel: 'Jira Event Trigger',
        layer: 'Layer 2: LangGraph',
        agentName: 'LangGraph Runtime',
        level: 'info',
        message: `Initialized StateGraph thread ${threadId} for ${scenario.ticketKey}: "${scenario.ticketTitle}"`,
      },
    ],
    checkpoints: [
      {
        checkpointId: 'ckpt_000',
        stepNumber: 0,
        nodeId: 'START',
        nodeLabel: 'Graph Initialized',
        timestamp: nowTimeLabel(),
        status: 'completed',
        stateSnapshot: structuredClone(initialState),
        filesSnapshot: [],
      },
    ],
    traces: [rootSpan],
    activeInterrupt: null,
    scenarioMeta: scenario,
    selfHealingEnabled,
    isFinished: false,
  };
}

export function buildCustomScenario(input: CustomJiraInput): ScenarioDefinition {
  const triggerCount = Object.values(input.suspectedTriggers).filter(Boolean).length;
  let initialChangeType: ChangeType = 'BUG_FIX';
  let riskTier: RiskTier = 'LOW';
  if (triggerCount >= 3) {
    initialChangeType = 'NEW_APP';
    riskTier = 'CRITICAL';
  } else if (triggerCount >= 1) {
    initialChangeType = 'ENHANCEMENT';
    riskTier = triggerCount === 2 ? 'HIGH' : 'MEDIUM';
  }

  const hasMigration = input.targetFiles.some(
    (f) => f.includes('prisma') || f.includes('migration') || f.includes('.sql')
  );

  return {
    id: 'custom_jira',
    shortLabel: `Custom · ${input.ticketKey}`,
    title: `Custom Jira: ${input.ticketKey}`,
    badgeText: `${initialChangeType} · ${riskTier} Risk`,
    ticketKey: input.ticketKey.trim() || 'PROJ-9001',
    ticketTitle: input.title.trim(),
    ticketDescription: input.description.trim(),
    requester: input.requester.trim() || 'engineer@enterprise.io',
    targetFiles:
      input.targetFiles.length > 0
        ? input.targetFiles
        : ['src/services/customFeature.ts'],
    initialChangeType,
    riskTier,
    riskTriggers: input.suspectedTriggers,
    fastTrackEligible: triggerCount === 0,
    requiresShellGate: hasMigration,
    triggersScopeEscalation: false,
    highlights: [
      `Custom Jira payload classified at Node 1`,
      triggerCount === 0
        ? 'Eligible for Fast-Track Governance bypass'
        : 'Triggers DeepAgents Architecture & Threat Review',
    ],
  };
}

function upsertFile(files: VirtualFile[], nextFile: VirtualFile): VirtualFile[] {
  const idx = files.findIndex((f) => f.path === nextFile.path);
  if (idx === -1) return [...files, nextFile];
  const copy = [...files];
  copy[idx] = nextFile;
  return copy;
}

function addSpan(
  traces: TraceSpan[],
  params: Omit<TraceSpan, 'startTimeMs'>
): TraceSpan[] {
  const totalMs = traces.reduce((acc, t) => Math.max(acc, t.startTimeMs + t.durationMs), 0);
  const startTimeMs = params.parentSpanId === 'span_root' ? totalMs : totalMs;
  return [...traces, { ...params, startTimeMs }];
}

function computeNextNodeAfterCurrent(
  current: GraphNodeId,
  state: SdlcGraphState,
  scenario: ScenarioDefinition
): GraphNodeId {
  const lastApproval = state.approvals[state.approvals.length - 1];
  switch (current) {
    case 'START':
      return 'node_1_triage';
    case 'node_1_triage':
      return 'gate_1_app_owner';
    case 'gate_1_app_owner':
      return state.fastTrackEligible ? 'sub_orchestrator' : 'node_2_arch_review';
    case 'node_2_arch_review':
      return 'gate_2_architect';
    case 'node_2b_remediation':
      return 'node_2_arch_review';
    case 'gate_2_architect':
      if (lastApproval?.decision === 'REQUEST_REMEDIATION') {
        return 'node_2b_remediation';
      }
      return 'node_2c_commit_adr';
    case 'node_2c_commit_adr':
      // If we returned here due to ScopeGuard retroactive escalation, resume at Gate 3 PR review
      if (state.scopeEscalated && state.completedNodes.includes('sub_scope_guard')) {
        return 'gate_3_tech_lead';
      }
      return 'sub_orchestrator';
    case 'sub_orchestrator':
      return 'sub_repo_explorer';
    case 'sub_repo_explorer':
      return 'sub_coder';
    case 'sub_coder':
      return 'sub_verifier';
    case 'sub_verifier':
      if (scenario.requiresShellGate && !state.shellCommandApproved) {
        return 'sub_shell_gate';
      }
      if (!state.testsPassed) {
        return 'sub_coder';
      }
      return 'sub_scope_guard';
    case 'sub_shell_gate':
      return state.shellCommandApproved ? 'sub_verifier' : 'sub_coder';
    case 'sub_scope_guard':
      return state.scopeEscalated && !state.completedNodes.includes('node_2c_commit_adr')
        ? 'node_2_arch_review'
        : 'gate_3_tech_lead';
    case 'gate_3_tech_lead':
      if (lastApproval?.decision === 'REQUEST_CHANGES') {
        return 'sub_coder';
      }
      return 'node_4_release_pack';
    case 'node_4_release_pack':
      return 'gate_4_cab';
    case 'gate_4_cab':
      return 'END';
    case 'END':
      return 'END';
  }
}

export async function advanceGraphStep(
  bundle: EngineBundle,
  aiConfig: AiEndpointConfig
): Promise<EngineBundle> {
  if (bundle.isFinished || bundle.activeInterrupt) {
    return bundle;
  }

  const nextNode = computeNextNodeAfterCurrent(
    bundle.state.currentNode,
    bundle.state,
    bundle.scenarioMeta
  );

  const meta = getNodeMetadata(nextNode);
  const nextState: SdlcGraphState = structuredClone(bundle.state);
  nextState.currentNode = nextNode;

  let nextFiles = [...bundle.files];
  const nextLogs = [...bundle.logs];
  let nextTraces = [...bundle.traces];
  let nextInterrupt: InterruptPayload | null = null;
  let isFinished = false;

  const resolvedEndpoint = resolveAgentEndpoint(aiConfig, meta.agentGroup);
  const endpointLabel =
    aiConfig.mode === 'deterministic'
      ? 'deterministic-sim'
      : resolvedEndpoint.endpointUrl;
  const modelLabel =
    aiConfig.mode === 'deterministic'
      ? 'rule-engine-v1'
      : resolvedEndpoint.model;

  const maybeCallAi = async (agentRole: string, systemInstruction: string, prompt: string) => {
    const res = await invokeConfiguredAiEndpoint({
      config: aiConfig,
      agentGroup: meta.agentGroup,
      agentRole,
      nodeId: nextNode,
      systemInstruction,
      prompt,
    });
    if (res?.error) {
      nextLogs.push({
        id: makeId('log'),
        timestamp: nowTimeLabel(),
        nodeId: nextNode,
        nodeLabel: meta.label,
        layer: meta.layer,
        agentName: agentRole,
        level: 'warning',
        message: `AI endpoint fallback (${res.endpointUsed}): ${res.error}. Continuing with deterministic state transition.`,
        endpointUsed: res.endpointUsed,
        modelUsed: res.model,
        latencyMs: res.latencyMs,
      });
    }
    return res;
  };

  if (nextNode === 'node_1_triage') {
    const aiRes = await maybeCallAi(
      'Zod Scope Classifier',
      'Classify the Jira ticket into NEW_APP, ENHANCEMENT, BUG_FIX, or EMERGENCY_HOTFIX and summarize risk triggers in 2 concise technical sentences.',
      `Ticket: ${nextState.ticketKey} - ${nextState.ticketTitle}\nDescription: ${nextState.ticketDescription}\nTarget Files: ${nextState.targetFiles.join(', ')}`
    );

    nextState.classifiedChangeType = bundle.scenarioMeta.initialChangeType;
    nextState.riskTier = bundle.scenarioMeta.riskTier;
    nextState.riskTriggers = { ...bundle.scenarioMeta.riskTriggers };
    nextState.fastTrackEligible = bundle.scenarioMeta.fastTrackEligible;
    nextState.completedNodes.push('node_1_triage');

    const activeFlags = Object.entries(nextState.riskTriggers)
      .filter(([, v]) => v)
      .map(([k]) => k);

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'LangChain Zod Classifier',
      level: 'reasoning',
      message: `Classified as ${nextState.classifiedChangeType} (${nextState.riskTier} risk). Active triggers: ${activeFlags.length > 0 ? activeFlags.join(', ') : 'None (Fast-Track Eligible)'}.`,
      detail: aiRes?.text || undefined,
      endpointUsed: aiRes && !aiRes.error ? aiRes.endpointUsed : endpointLabel,
      modelUsed: aiRes && !aiRes.error ? aiRes.model : modelLabel,
      latencyMs: aiRes?.latencyMs ?? 210,
      tokens: aiRes?.tokens ?? 312,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_root',
      name: 'Node 1: Scope & Risk Triage (withStructuredOutput)',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'llm',
      status: 'success',
      durationMs: aiRes?.latencyMs ?? 210,
      tokensIn: 194,
      tokensOut: aiRes?.tokens ? Math.max(40, aiRes.tokens - 194) : 118,
      endpoint: aiRes && !aiRes.error ? aiRes.endpointUsed : endpointLabel,
      model: aiRes && !aiRes.error ? aiRes.model : modelLabel,
      metadata: {
        changeType: nextState.classifiedChangeType,
        fastTrack: nextState.fastTrackEligible,
      },
    });
  } else if (nextNode === 'gate_1_app_owner') {
    const interruptPayload: InterruptPayload = {
      interruptId: makeId('int'),
      gateNodeId: 'gate_1_app_owner',
      gateTitle: 'HITL Gate 1: App Owner Path Confirmation',
      layer: 'Layer 2: LangGraph',
      reviewerRole: 'Application Owner (E. Vance)',
      summary: nextState.fastTrackEligible
        ? `Triage classified ${nextState.ticketKey} as LOW risk (${nextState.classifiedChangeType}). Confirm Fast-Track bypass or escalate to full Architecture Review.`
        : `Triage classified ${nextState.ticketKey} as ${nextState.riskTier} risk (${nextState.classifiedChangeType}). Confirm routing to DeepAgents Architecture & Threat Review.`,
      payloadJson: {
        interruptType: 'GATE_1_APP_OWNER_TRIAGE',
        ticketKey: nextState.ticketKey,
        classifiedChangeType: nextState.classifiedChangeType,
        riskTier: nextState.riskTier,
        riskTriggers: nextState.riskTriggers,
        proposedRoute: nextState.fastTrackEligible ? 'FAST_TRACK_CODING' : 'FULL_GOVERNANCE_NODE_2',
      },
      actions: nextState.fastTrackEligible
        ? [
            { id: 'confirm_fast', label: 'Confirm Fast-Track Path', variant: 'primary', resumeValue: 'CONFIRM_PATH' },
            { id: 'override_full', label: 'Escalate to Full SDD Review', variant: 'warning', resumeValue: 'OVERRIDE_TO_FULL' },
          ]
        : [
            { id: 'confirm_full', label: 'Approve Governance Route', variant: 'primary', resumeValue: 'CONFIRM_PATH' },
          ],
      defaultNotes: nextState.fastTrackEligible
        ? 'Confirmed low-risk UI scope; fast-track to Delegated Coding Subgraph.'
        : 'Confirmed regulated scope; proceed to parallel Privacy, Security & Infra review.',
    };

    nextInterrupt = interruptPayload;
    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'LangGraph interrupt()',
      level: 'interrupt',
      message: `Graph execution paused at Gate 1 via interrupt(). State persisted to MemorySaver.`,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_root',
      name: 'HITL Gate 1: interrupt(app_owner_confirm)',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'interrupt',
      status: 'paused',
      durationMs: 12,
      tokensIn: 0,
      tokensOut: 0,
      endpoint: 'MemorySaver',
      model: 'langgraph-interrupt',
    });
  } else if (nextNode === 'node_2_arch_review') {
    const aiRes = await maybeCallAi(
      'DeepAgents Architecture Panel',
      'Act as Privacy, Security, and Infrastructure sub-agents. Summarize the top 3 compliance controls and ADR decision for this ticket in 3 bullet points.',
      `Ticket: ${nextState.ticketKey} (${nextState.ticketTitle})\nTriggers: ${JSON.stringify(nextState.riskTriggers)}\nEscalated: ${nextState.scopeEscalated}\nRevision: ${nextState.revisionCount}`
    );

    const gapReport = buildComplianceGapReport({
      ticketKey: nextState.ticketKey,
      ticketTitle: nextState.ticketTitle,
      riskTier: nextState.riskTier || 'HIGH',
      revisionCount: nextState.revisionCount,
      escalated: nextState.scopeEscalated,
      triggers: nextState.riskTriggers,
      aiSummary: aiRes?.text || undefined,
    });

    const adrDraft = buildAdrDraft({
      ticketKey: nextState.ticketKey,
      ticketTitle: nextState.ticketTitle,
      revisionCount: nextState.revisionCount,
      aiSummary: aiRes?.text || undefined,
    });

    nextFiles = upsertFile(nextFiles, gapReport);
    nextFiles = upsertFile(nextFiles, adrDraft);
    nextState.adrPath = adrDraft.path;
    if (!nextState.completedNodes.includes('node_2_arch_review')) {
      nextState.completedNodes.push('node_2_arch_review');
    }

    const parentArchSpanId = makeId('span_arch');
    nextTraces = addSpan(nextTraces, {
      spanId: parentArchSpanId,
      parentSpanId: 'span_root',
      name: 'Node 2: DeepAgents Parallel Arch & Threat Review',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'chain',
      status: 'success',
      durationMs: aiRes?.latencyMs ?? 640,
      tokensIn: 480,
      tokensOut: aiRes?.tokens ? Math.max(120, aiRes.tokens - 480) : 520,
      endpoint: aiRes && !aiRes.error ? aiRes.endpointUsed : endpointLabel,
      model: aiRes && !aiRes.error ? aiRes.model : modelLabel,
      metadata: { revision: nextState.revisionCount },
    });

    for (const specialist of ['Privacy Sub-Agent', 'Security Threat Sub-Agent', 'Infra Capacity Sub-Agent']) {
      nextTraces = addSpan(nextTraces, {
        spanId: makeId('span'),
        parentSpanId: parentArchSpanId,
        name: specialist,
        nodeId: nextNode,
        layer: 'Layer 3: DeepAgents',
        runType: 'llm',
        status: 'success',
        durationMs: 190,
        tokensIn: 160,
        tokensOut: 175,
        endpoint: aiRes && !aiRes.error ? aiRes.endpointUsed : endpointLabel,
        model: aiRes && !aiRes.error ? aiRes.model : modelLabel,
      });
    }

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'DeepAgents Panel',
      level: 'tool',
      message: `Parallel Privacy, Security & Infra sub-agents generated ${gapReport.path} and drafted ${adrDraft.path}.`,
      detail: aiRes?.text || undefined,
      endpointUsed: aiRes && !aiRes.error ? aiRes.endpointUsed : endpointLabel,
      modelUsed: aiRes && !aiRes.error ? aiRes.model : modelLabel,
      latencyMs: aiRes?.latencyMs ?? 640,
      tokens: aiRes?.tokens ?? 1000,
    });
  } else if (nextNode === 'node_2b_remediation') {
    nextState.revisionCount += 1;
    if (!nextState.completedNodes.includes('node_2b_remediation')) {
      nextState.completedNodes.push('node_2b_remediation');
    }
    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'DeepAgents Remediation Planner',
      level: 'warning',
      message: `Incorporated Architect remediation feedback (Revision #${nextState.revisionCount}). Re-invoking parallel review panel.`,
    });
    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_root',
      name: 'Node 2b: Apply Remediation Controls',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'chain',
      status: 'success',
      durationMs: 150,
      tokensIn: 140,
      tokensOut: 95,
      endpoint: endpointLabel,
      model: modelLabel,
    });
  } else if (nextNode === 'gate_2_architect') {
    nextInterrupt = {
      interruptId: makeId('int'),
      gateNodeId: 'gate_2_architect',
      gateTitle: 'HITL Gate 2: Enterprise Architect & InfoSec Sign-Off',
      layer: 'Layer 2: LangGraph',
      reviewerRole: 'Enterprise Architect & InfoSec Lead',
      summary: nextState.scopeEscalated
        ? `ScopeGuard escalated ${nextState.ticketKey} retroactively. Review the updated Gap Report and ADR-0042 before unlocking PR Gate 3.`
        : `Review the Compliance Gap Report and ADR-0042.md draft. Approve, request remediation loop, or grant a formal risk exception.`,
      payloadJson: {
        interruptType: 'GATE_2_ARCH_INFOSEC_REVIEW',
        ticketKey: nextState.ticketKey,
        adrDraftPath: nextState.adrPath,
        revisionCount: nextState.revisionCount,
        scopeEscalated: nextState.scopeEscalated,
        riskTier: nextState.riskTier,
      },
      actions: [
        { id: 'approve_adr', label: 'Approve ADR (Commit)', variant: 'primary', resumeValue: 'APPROVE' },
        { id: 'request_remediation', label: 'Request Remediation', variant: 'warning', resumeValue: 'REQUEST_REMEDIATION' },
        { id: 'grant_exception', label: 'Grant Risk Exception', variant: 'secondary', resumeValue: 'GRANT_EXCEPTION' },
      ],
      defaultNotes: 'Threat model & ADR-0042 controls verified. Approved for commit and delegated implementation.',
    };

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'LangGraph interrupt()',
      level: 'interrupt',
      message: `Paused at Gate 2 awaiting Enterprise Architect & InfoSec decision on ADR-0042.`,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_root',
      name: 'HITL Gate 2: interrupt(architect_review)',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'interrupt',
      status: 'paused',
      durationMs: 14,
      tokensIn: 0,
      tokensOut: 0,
      endpoint: 'MemorySaver',
      model: 'langgraph-interrupt',
    });
  } else if (nextNode === 'node_2c_commit_adr') {
    const commitSha = `adr-${Math.random().toString(16).slice(2, 9)}`;
    nextState.adrCommitSha = commitSha;
    if (!nextState.completedNodes.includes('node_2c_commit_adr')) {
      nextState.completedNodes.push('node_2c_commit_adr');
    }

    const committedAdr = buildAdrDraft({
      ticketKey: nextState.ticketKey,
      ticketTitle: nextState.ticketTitle,
      revisionCount: nextState.revisionCount,
      committedSha: commitSha,
      exceptionRationale: nextState.exceptionRationale,
    });
    nextFiles = upsertFile(nextFiles, committedAdr);

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'VirtualFS Git Committer',
      level: 'success',
      message: `Committed ${committedAdr.path} to /docs/adr/ (SHA ${commitSha}).`,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_root',
      name: 'Node 2c: Commit ADR-0042.md to VirtualFS',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'tool',
      status: 'success',
      durationMs: 95,
      tokensIn: 40,
      tokensOut: 25,
      endpoint: 'virtual-fs',
      model: 'git-commit-tool',
    });
  } else if (nextNode === 'sub_orchestrator') {
    nextState.todos = [
      { id: 't1', label: 'Analyze AST & module dependencies', owner: 'RepoExplorer', status: 'in_progress' },
      { id: 't2', label: 'Generate scoped implementation diff & tests', owner: 'Implementation Coder', status: 'pending' },
      { id: 't3', label: 'Execute TypeScript, Unit Tests & Semgrep SAST', owner: 'LangSmith Sandbox Verifier', status: 'pending' },
      { id: 't4', label: 'Verify diff scope boundaries against Gate 1/2', owner: 'ScopeGuard', status: 'pending' },
    ];
    if (!nextState.completedNodes.includes('sub_orchestrator')) {
      nextState.completedNodes.push('sub_orchestrator');
    }

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'Lead Coding Orchestrator',
      level: 'info',
      message: `Entered Delegated Coding Assistant Subgraph. Executed write_todos (4 tasks) referencing ${nextState.adrPath || 'Fast-Track Baseline'}.`,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: 'span_subgraph_coding',
      parentSpanId: 'span_root',
      name: 'Subgraph: Delegated Coding Assistant',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'subgraph',
      status: 'running',
      durationMs: 120,
      tokensIn: 210,
      tokensOut: 145,
      endpoint: endpointLabel,
      model: modelLabel,
    });
  } else if (nextNode === 'sub_repo_explorer') {
    nextState.todos = nextState.todos.map((t) =>
      t.id === 't1' ? { ...t, status: 'completed' } : t.id === 't2' ? { ...t, status: 'in_progress' } : t
    );
    if (!nextState.completedNodes.includes('sub_repo_explorer')) {
      nextState.completedNodes.push('sub_repo_explorer');
    }

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'RepoExplorer Sub-Agent',
      level: 'tool',
      message: `Scanned AST for ${nextState.targetFiles.length} target modules (${nextState.targetFiles.join(', ')}). Compressed symbol context to 1,420 tokens.`,
      latencyMs: 260,
      tokens: 390,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_subgraph_coding',
      name: 'RepoExplorer: AST & Dependency Graph Scan',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'tool',
      status: 'success',
      durationMs: 260,
      tokensIn: 240,
      tokensOut: 150,
      endpoint: 'ast-indexer',
      model: modelLabel,
    });
  } else if (nextNode === 'sub_coder') {
    const isRetryPatch = nextState.selfHealingAttempts > 0;
    const aiRes = await maybeCallAi(
      'Implementation Coder Sub-Agent',
      'Describe the scoped TypeScript implementation and security guardrails applied in 2 concise sentences.',
      `Ticket: ${nextState.ticketKey} - ${nextState.ticketTitle}\nFiles: ${nextState.targetFiles.join(', ')}\nPatch retry attempt: ${nextState.selfHealingAttempts}`
    );

    const diffFile = buildScopedDiff({
      scenarioId: bundle.scenarioMeta.id,
      ticketKey: nextState.ticketKey,
      patched: isRetryPatch || !bundle.selfHealingEnabled,
      aiSnippet: aiRes?.text || undefined,
    });
    nextFiles = upsertFile(nextFiles, diffFile);
    nextState.prDiffSha = `diff-${Math.random().toString(16).slice(2, 9)}`;

    nextState.todos = nextState.todos.map((t) =>
      t.id === 't2' ? { ...t, status: 'completed' } : t.id === 't3' ? { ...t, status: 'in_progress' } : t
    );
    if (!nextState.completedNodes.includes('sub_coder')) {
      nextState.completedNodes.push('sub_coder');
    }

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'Implementation Coder',
      level: isRetryPatch ? 'success' : 'reasoning',
      message: isRetryPatch
        ? `Self-Healing Patch #${nextState.selfHealingAttempts}: Remediated SAST/TypeScript finding in ${diffFile.path} (${nextState.prDiffSha}).`
        : `Synthesized scoped unified git diff in ${diffFile.path} (${nextState.prDiffSha}).`,
      detail: aiRes?.text || undefined,
      endpointUsed: aiRes && !aiRes.error ? aiRes.endpointUsed : endpointLabel,
      modelUsed: aiRes && !aiRes.error ? aiRes.model : modelLabel,
      latencyMs: aiRes?.latencyMs ?? 480,
      tokens: aiRes?.tokens ?? 840,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_subgraph_coding',
      name: isRetryPatch
        ? `Implementation Coder (Self-Heal Patch #${nextState.selfHealingAttempts})`
        : 'Implementation Coder: Generate Unified Diff',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'llm',
      status: 'success',
      durationMs: aiRes?.latencyMs ?? 480,
      tokensIn: 460,
      tokensOut: aiRes?.tokens ? Math.max(120, aiRes.tokens - 460) : 380,
      endpoint: aiRes && !aiRes.error ? aiRes.endpointUsed : endpointLabel,
      model: aiRes && !aiRes.error ? aiRes.model : modelLabel,
    });
  } else if (nextNode === 'sub_verifier') {
    if (bundle.scenarioMeta.requiresShellGate && !nextState.shellCommandApproved) {
      nextState.todos = nextState.todos.map((t) =>
        t.id === 't3' ? { ...t, status: 'blocked' } : t
      );
      nextLogs.push({
        id: makeId('log'),
        timestamp: nowTimeLabel(),
        nodeId: nextNode,
        nodeLabel: meta.label,
        layer: meta.layer,
        agentName: 'LangSmith Sandbox Runner',
        level: 'warning',
        message: `Sandbox intercepted privileged schema command: "npx prisma migrate dev --name add_customer_kyc_index". Routing to nested ShellGate.`,
      });
      nextTraces = addSpan(nextTraces, {
        spanId: makeId('span'),
        parentSpanId: 'span_subgraph_coding',
        name: 'LangSmith Sandbox: Command Policy Intercept',
        nodeId: nextNode,
        layer: 'Cross-Cutting: LangSmith',
        runType: 'tool',
        status: 'paused',
        durationMs: 110,
        tokensIn: 0,
        tokensOut: 0,
        endpoint: 'langsmith-sandbox',
        model: 'policy-enforcer',
      });
    } else if (bundle.selfHealingEnabled && nextState.selfHealingAttempts === 0) {
      nextState.selfHealingAttempts = 1;
      nextState.testsPassed = false;
      nextState.sastPassed = false;

      const failMsg =
        bundle.scenarioMeta.id === 'scenario_b_invoice_fix'
          ? `TS2339: Property 'rawAmount' does not exist on type 'InvoiceLineItem'. Expected tabular formatCurrency() call.`
          : bundle.scenarioMeta.id === 'scenario_d_prisma_migration'
            ? `SAST [SEMGREP-SQLI-004]: Unsafe $executeRawUnsafe interpolation detected in accountKycRepo.ts:10.`
            : bundle.scenarioMeta.id === 'scenario_c_disguised_auth'
              ? `SAST [SEC-JWT-002]: jwt.decode() used without signature verification in authMiddleware.ts:21.`
              : `SAST [PRIV-LOG-007]: Unmasked PII 'taxId' written to console.log and missing Zod schema check in stripeBillingSync.ts:11.`;

      nextLogs.push({
        id: makeId('log'),
        timestamp: nowTimeLabel(),
        nodeId: nextNode,
        nodeLabel: meta.label,
        layer: 'Cross-Cutting: LangSmith',
        agentName: 'Sandbox Verifier (Retry #1)',
        level: 'error',
        message: `Verification failed on Attempt #1 -> ${failMsg} Feeding stack trace back to Implementation Coder.`,
      });

      nextTraces = addSpan(nextTraces, {
        spanId: makeId('span'),
        parentSpanId: 'span_subgraph_coding',
        name: 'LangSmith Sandbox: Test & SAST (Attempt #1 Failed)',
        nodeId: nextNode,
        layer: 'Cross-Cutting: LangSmith',
        runType: 'tool',
        status: 'error',
        durationMs: 420,
        tokensIn: 0,
        tokensOut: 0,
        endpoint: 'langsmith-sandbox',
        model: 'tsc+vitest+semgrep',
      });
    } else {
      nextState.testsPassed = true;
      nextState.sastPassed = true;
      nextState.todos = nextState.todos.map((t) =>
        t.id === 't3' ? { ...t, status: 'completed' } : t.id === 't4' ? { ...t, status: 'in_progress' } : t
      );
      if (!nextState.completedNodes.includes('sub_verifier')) {
        nextState.completedNodes.push('sub_verifier');
      }

      nextLogs.push({
        id: makeId('log'),
        timestamp: nowTimeLabel(),
        nodeId: nextNode,
        nodeLabel: meta.label,
        layer: 'Cross-Cutting: LangSmith',
        agentName: 'Sandbox Verifier',
        level: 'success',
        message: `LangSmith Sandbox passed: tsc --noEmit (0 errors), Vitest (18/18 passed), Semgrep SAST (0 critical/high).`,
        latencyMs: 530,
      });

      nextTraces = addSpan(nextTraces, {
        spanId: makeId('span'),
        parentSpanId: 'span_subgraph_coding',
        name: 'LangSmith Sandbox: Test, Lint & SAST Passed',
        nodeId: nextNode,
        layer: 'Cross-Cutting: LangSmith',
        runType: 'tool',
        status: 'success',
        durationMs: 530,
        tokensIn: 0,
        tokensOut: 0,
        endpoint: 'langsmith-sandbox',
        model: 'tsc+vitest+semgrep',
      });
    }
  } else if (nextNode === 'sub_shell_gate') {
    nextInterrupt = {
      interruptId: makeId('int'),
      gateNodeId: 'sub_shell_gate',
      gateTitle: 'Nested Subgraph ShellGate: Sandbox Command Approval',
      layer: 'Layer 2: LangGraph',
      reviewerRole: 'Developer / DBA Operator',
      summary:
        'LangSmith Sandboxes intercepted a database DDL migration command inside the Coding Subgraph. Confirm execution with ALLOW_ONCE to proceed.',
      payloadJson: {
        interruptType: 'SUBGRAPH_SHELL_GATE',
        sandboxId: 'sbx-prisma-89f1',
        command: 'npx prisma migrate dev --name add_customer_kyc_index',
        workingDir: '/workspace/app',
        impactedTable: 'Account (adds encrypted_tax_ref, kyc_verified_at, composite index)',
      },
      actions: [
        { id: 'allow_once', label: 'ALLOW_ONCE (Run Migration)', variant: 'primary', resumeValue: 'ALLOW_ONCE' },
        { id: 'deny_cmd', label: 'Deny & Rewrite Patch', variant: 'danger', resumeValue: 'DENY' },
      ],
      defaultNotes: 'Verified additive nullable migration & non-blocking index creation; approved once in sandbox.',
    };

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'Subgraph ShellGate',
      level: 'interrupt',
      message: `Nested subgraph interrupt() paused execution for privileged shell confirmation: "npx prisma migrate dev".`,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_subgraph_coding',
      name: 'Subgraph ShellGate: interrupt(ALLOW_ONCE)',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'interrupt',
      status: 'paused',
      durationMs: 10,
      tokensIn: 0,
      tokensOut: 0,
      endpoint: 'MemorySaver',
      model: 'subgraph-interrupt',
    });
  } else if (nextNode === 'sub_scope_guard') {
    nextState.todos = nextState.todos.map((t) =>
      t.id === 't4' ? { ...t, status: 'completed' } : t
    );
    if (!nextState.completedNodes.includes('sub_scope_guard')) {
      nextState.completedNodes.push('sub_scope_guard');
    }

    if (bundle.scenarioMeta.triggersScopeEscalation && !nextState.scopeEscalated) {
      nextState.scopeEscalated = true;
      nextState.fastTrackEligible = false;
      nextState.riskTier = 'HIGH';
      nextState.riskTriggers = {
        ...nextState.riskTriggers,
        modifiesAuthOrAccessControl: true,
        introducesExternalIntegration: true,
      };
      // Un-skip Node 2 / Gate 2 / Node 2c so they illuminate as active escalation route
      nextState.skippedNodes = nextState.skippedNodes.filter(
        (n) => n !== 'node_2_arch_review' && n !== 'gate_2_architect' && n !== 'node_2c_commit_adr'
      );

      nextLogs.push({
        id: makeId('log'),
        timestamp: nowTimeLabel(),
        nodeId: nextNode,
        nodeLabel: meta.label,
        layer: meta.layer,
        agentName: 'Dynamic ScopeGuard',
        level: 'warning',
        message: `SCOPE ESCALATION DETECTED: Diff modifies src/middleware/authMiddleware.ts and adds outbound webhook hooks.partner-crm.io. Escalating backward to Node 2 for retroactive ADR & Gate 2 InfoSec sign-off!`,
      });

      nextTraces = addSpan(nextTraces, {
        spanId: makeId('span'),
        parentSpanId: 'span_subgraph_coding',
        name: 'ScopeGuard: Dynamic Escalation -> Node 2',
        nodeId: nextNode,
        layer: meta.layer,
        runType: 'chain',
        status: 'success',
        durationMs: 95,
        tokensIn: 110,
        tokensOut: 75,
        endpoint: 'ast-diff-policy',
        model: 'scope-guard-v1',
        metadata: { escalated: true },
      });
    } else {
      nextLogs.push({
        id: makeId('log'),
        timestamp: nowTimeLabel(),
        nodeId: nextNode,
        nodeLabel: meta.label,
        layer: meta.layer,
        agentName: 'Dynamic ScopeGuard',
        level: 'success',
        message: `ScopeGuard verified diff boundaries align with ${nextState.fastTrackEligible ? 'Fast-Track UI policy' : 'committed ADR-0042.md'}. Proceeding to Gate 3 PR Review.`,
      });

      nextTraces = addSpan(nextTraces, {
        spanId: makeId('span'),
        parentSpanId: 'span_subgraph_coding',
        name: 'ScopeGuard: Diff Boundaries Verified',
        nodeId: nextNode,
        layer: meta.layer,
        runType: 'chain',
        status: 'success',
        durationMs: 75,
        tokensIn: 90,
        tokensOut: 40,
        endpoint: 'ast-diff-policy',
        model: 'scope-guard-v1',
        metadata: { escalated: false },
      });
    }
  } else if (nextNode === 'gate_3_tech_lead') {
    nextInterrupt = {
      interruptId: makeId('int'),
      gateNodeId: 'gate_3_tech_lead',
      gateTitle: 'HITL Gate 3: Tech Lead & Security Champion PR Review',
      layer: 'Layer 2: LangGraph',
      reviewerRole: 'Tech Lead & Security Champion',
      summary:
        'Inspect the verified unified diff, Semgrep SAST pass, and LangSmith Sandbox test logs before approving PR merge into main.',
      payloadJson: {
        interruptType: 'GATE_3_TECH_LEAD_PR_MERGE',
        ticketKey: nextState.ticketKey,
        prDiffSha: nextState.prDiffSha,
        testsPassed: nextState.testsPassed,
        sastPassed: nextState.sastPassed,
        selfHealingAttempts: nextState.selfHealingAttempts,
        adrCommitSha: nextState.adrCommitSha,
      },
      actions: [
        { id: 'approve_pr', label: 'Approve & Merge PR', variant: 'primary', resumeValue: 'APPROVE_PR' },
        { id: 'request_changes', label: 'Request Diff Changes', variant: 'warning', resumeValue: 'REQUEST_CHANGES' },
      ],
      defaultNotes: 'Code diff, unit tests, and Semgrep SAST output verified cleanly. Approved for merge.',
    };

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'LangGraph interrupt()',
      level: 'interrupt',
      message: `Paused at Gate 3 awaiting Tech Lead & Security Champion PR sign-off (${nextState.prDiffSha}).`,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_root',
      name: 'HITL Gate 3: interrupt(tech_lead_pr)',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'interrupt',
      status: 'paused',
      durationMs: 12,
      tokensIn: 0,
      tokensOut: 0,
      endpoint: 'MemorySaver',
      model: 'langgraph-interrupt',
    });
  } else if (nextNode === 'node_4_release_pack') {
    const crId = 'CHG0094812';
    nextState.serviceNowCrId = crId;
    if (!nextState.completedNodes.includes('node_4_release_pack')) {
      nextState.completedNodes.push('node_4_release_pack');
    }

    const aiRes = await maybeCallAi(
      'Release Evidence Packager',
      'Write a 2-sentence executive CAB deployment readiness summary citing risk controls and verification evidence.',
      `CR: ${crId}\nTicket: ${nextState.ticketKey}\nRisk Tier: ${nextState.riskTier}\nApprovals: ${nextState.approvals.length}`
    );

    const crFile = buildServiceNowCr({
      crId,
      ticketKey: nextState.ticketKey,
      ticketTitle: nextState.ticketTitle,
      riskTier: nextState.riskTier || 'LOW',
      adrPath: nextState.adrPath,
      adrCommitSha: nextState.adrCommitSha,
      prDiffSha: nextState.prDiffSha || 'diff-verified',
      langSmithAuditUrl: nextState.langSmithAuditUrl || '',
      approvals: nextState.approvals,
    });
    nextFiles = upsertFile(nextFiles, crFile);

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'Release Evidence Packager',
      level: 'tool',
      message: `Compiled immutable ServiceNow Change Request ${crId} linking ${nextState.approvals.length} HITL signatures and LangSmith Audit Trace.`,
      detail: aiRes?.text || undefined,
      endpointUsed: aiRes && !aiRes.error ? aiRes.endpointUsed : endpointLabel,
      modelUsed: aiRes && !aiRes.error ? aiRes.model : modelLabel,
      latencyMs: aiRes?.latencyMs ?? 240,
      tokens: aiRes?.tokens ?? 360,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_root',
      name: `Node 4: Compile ServiceNow ${crId}`,
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'chain',
      status: 'success',
      durationMs: aiRes?.latencyMs ?? 240,
      tokensIn: 200,
      tokensOut: aiRes?.tokens ? Math.max(60, aiRes.tokens - 200) : 160,
      endpoint: aiRes && !aiRes.error ? aiRes.endpointUsed : endpointLabel,
      model: aiRes && !aiRes.error ? aiRes.model : modelLabel,
    });
  } else if (nextNode === 'gate_4_cab') {
    nextInterrupt = {
      interruptId: makeId('int'),
      gateNodeId: 'gate_4_cab',
      gateTitle: 'HITL Gate 4: Change Advisory Board (CAB) Release Approval',
      layer: 'Layer 2: LangGraph',
      reviewerRole: 'CAB Release Manager',
      summary: `Review ServiceNow Change Request ${nextState.serviceNowCrId} and the immutable LangSmith Audit Trail before authorizing production release.`,
      payloadJson: {
        interruptType: 'GATE_4_CAB_PRODUCTION_DEPLOY',
        serviceNowCrId: nextState.serviceNowCrId,
        ticketKey: nextState.ticketKey,
        adrCommitSha: nextState.adrCommitSha,
        prDiffSha: nextState.prDiffSha,
        langSmithAuditUrl: nextState.langSmithAuditUrl,
        approvalsCount: nextState.approvals.length,
      },
      actions: [
        { id: 'approve_deploy', label: 'Authorize Production Deploy', variant: 'primary', resumeValue: 'APPROVE_DEPLOY' },
      ],
      defaultNotes: 'Complete SDLC Evidence Pack & audit trail verified. Approved for production deployment window.',
    };

    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: nextNode,
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'LangGraph interrupt()',
      level: 'interrupt',
      message: `Paused at Gate 4 awaiting CAB authorization for ServiceNow ${nextState.serviceNowCrId}.`,
    });

    nextTraces = addSpan(nextTraces, {
      spanId: makeId('span'),
      parentSpanId: 'span_root',
      name: 'HITL Gate 4: interrupt(cab_deploy)',
      nodeId: nextNode,
      layer: meta.layer,
      runType: 'interrupt',
      status: 'paused',
      durationMs: 12,
      tokensIn: 0,
      tokensOut: 0,
      endpoint: 'MemorySaver',
      model: 'langgraph-interrupt',
    });
  } else if (nextNode === 'END') {
    isFinished = true;
    nextState.completedNodes.push('END');
    nextTraces = nextTraces.map((t) =>
      t.spanId === 'span_root' ? { ...t, status: 'success' } : t
    );
    nextLogs.push({
      id: makeId('log'),
      timestamp: nowTimeLabel(),
      nodeId: 'END',
      nodeLabel: meta.label,
      layer: meta.layer,
      agentName: 'LangGraph Runtime',
      level: 'success',
      message: `Workflow completed! Production deployment authorized under ${nextState.serviceNowCrId} with ${nextState.approvals.length} audited HITL approvals.`,
    });
  }

  const nextStepNumber = bundle.checkpoints.length;
  const checkpoint: CheckpointSnapshot = {
    checkpointId: `ckpt_${String(nextStepNumber).padStart(3, '0')}`,
    stepNumber: nextStepNumber,
    nodeId: nextNode,
    nodeLabel: meta.label,
    timestamp: nowTimeLabel(),
    status: nextInterrupt ? 'interrupted' : 'completed',
    stateSnapshot: structuredClone(nextState),
    filesSnapshot: structuredClone(nextFiles),
  };

  return {
    ...bundle,
    state: nextState,
    files: nextFiles,
    logs: nextLogs,
    checkpoints: [...bundle.checkpoints, checkpoint],
    traces: nextTraces,
    activeInterrupt: nextInterrupt,
    isFinished,
  };
}

export function resumeFromInterrupt(
  bundle: EngineBundle,
  resumeValue: string,
  reviewerNotes: string
): EngineBundle {
  if (!bundle.activeInterrupt) return bundle;

  const interrupt = bundle.activeInterrupt;
  const nextState: SdlcGraphState = structuredClone(bundle.state);
  const nextLogs = [...bundle.logs];
  let nextFiles = [...bundle.files];

  const cleanNotes = reviewerNotes.trim() || interrupt.defaultNotes;
  const timestamp = nowTimeLabel();

  nextState.approvals.push({
    gate: interrupt.gateTitle,
    decision: resumeValue,
    reviewerId: interrupt.reviewerRole,
    rationale: cleanNotes,
    timestamp,
  });

  if (!nextState.completedNodes.includes(interrupt.gateNodeId)) {
    nextState.completedNodes.push(interrupt.gateNodeId);
  }

  // Handle decision-specific state transitions
  if (interrupt.gateNodeId === 'gate_1_app_owner') {
    if (resumeValue === 'OVERRIDE_TO_FULL') {
      nextState.fastTrackEligible = false;
      nextState.riskTier = nextState.riskTier === 'LOW' ? 'MEDIUM' : nextState.riskTier;
    } else if (nextState.fastTrackEligible) {
      nextState.skippedNodes = Array.from(
        new Set([
          ...nextState.skippedNodes,
          'node_2_arch_review',
          'node_2b_remediation',
          'gate_2_architect',
          'node_2c_commit_adr',
        ])
      );
    }
  } else if (interrupt.gateNodeId === 'gate_2_architect') {
    if (resumeValue === 'REQUEST_REMEDIATION') {
      nextState.completedNodes = nextState.completedNodes.filter(
        (n) => n !== 'gate_2_architect'
      );
    } else if (resumeValue === 'GRANT_EXCEPTION') {
      nextState.exceptionGranted = true;
      nextState.exceptionRationale = cleanNotes;
    }
  } else if (interrupt.gateNodeId === 'sub_shell_gate') {
    if (resumeValue === 'ALLOW_ONCE') {
      nextState.shellCommandApproved = true;
    } else {
      nextState.shellCommandApproved = false;
      nextState.selfHealingAttempts += 1;
    }
  } else if (interrupt.gateNodeId === 'gate_3_tech_lead') {
    if (resumeValue === 'REQUEST_CHANGES') {
      nextState.testsPassed = false;
      nextState.selfHealingAttempts += 1;
      nextState.completedNodes = nextState.completedNodes.filter(
        (n) => n !== 'gate_3_tech_lead'
      );
    }
  }

  // Mark paused interrupt span as success
  const nextTraces = bundle.traces.map((t) =>
    t.status === 'paused' && t.nodeId === interrupt.gateNodeId
      ? { ...t, status: 'success' as const, durationMs: 320 }
      : t
  );

  nextLogs.push({
    id: makeId('log'),
    timestamp,
    nodeId: interrupt.gateNodeId,
    nodeLabel: interrupt.gateTitle,
    layer: 'Layer 2: LangGraph',
    agentName: `Command({ resume: "${resumeValue}" })`,
    level: 'success',
    message: `${interrupt.reviewerRole} dispatched Command({ resume: "${resumeValue}" }) — "${cleanNotes}"`,
  });

  if (nextState.serviceNowCrId) {
    nextFiles = upsertFile(
      nextFiles,
      buildServiceNowCr({
        crId: nextState.serviceNowCrId,
        ticketKey: nextState.ticketKey,
        ticketTitle: nextState.ticketTitle,
        riskTier: nextState.riskTier || 'LOW',
        adrPath: nextState.adrPath,
        adrCommitSha: nextState.adrCommitSha,
        prDiffSha: nextState.prDiffSha || 'diff-verified',
        langSmithAuditUrl: nextState.langSmithAuditUrl || '',
        approvals: nextState.approvals,
      })
    );
  }

  const nextStepNumber = bundle.checkpoints.length;
  const checkpoint: CheckpointSnapshot = {
    checkpointId: `ckpt_${String(nextStepNumber).padStart(3, '0')}`,
    stepNumber: nextStepNumber,
    nodeId: interrupt.gateNodeId,
    nodeLabel: `Resumed: ${resumeValue}`,
    timestamp,
    status: 'resumed',
    stateSnapshot: structuredClone(nextState),
    filesSnapshot: structuredClone(nextFiles),
  };

  return {
    ...bundle,
    state: nextState,
    files: nextFiles,
    logs: nextLogs,
    checkpoints: [...bundle.checkpoints, checkpoint],
    traces: nextTraces,
    activeInterrupt: null,
  };
}

export function restoreCheckpoint(
  bundle: EngineBundle,
  checkpointId: string
): EngineBundle {
  const idx = bundle.checkpoints.findIndex((c) => c.checkpointId === checkpointId);
  if (idx === -1) return bundle;
  const target = bundle.checkpoints[idx];

  const restoredState = structuredClone(target.stateSnapshot);
  if (target.status === 'interrupted' && idx > 0) {
    restoredState.currentNode = bundle.checkpoints[idx - 1].nodeId;
  }
  const restoredFiles =
    target.filesSnapshot.length > 0 ? structuredClone(target.filesSnapshot) : bundle.files.slice(0, 1);

  return {
    ...bundle,
    state: restoredState,
    files: restoredFiles,
    checkpoints: bundle.checkpoints.slice(0, idx + 1),
    activeInterrupt: null,
    isFinished: target.nodeId === 'END',
    logs: [
      ...bundle.logs,
      {
        id: makeId('log'),
        timestamp: nowTimeLabel(),
        nodeId: target.nodeId,
        nodeLabel: target.nodeLabel,
        layer: 'Layer 2: LangGraph',
        agentName: 'MemorySaver Time-Travel',
        level: 'warning',
        message: `Time-traveled graph state back to ${target.checkpointId} (${target.nodeLabel}).`,
      },
    ],
  };
}

export function getDefaultScenario(): ScenarioDefinition {
  return SCENARIO_PRESETS[0];
}
