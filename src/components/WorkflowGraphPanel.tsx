import { useEffect, useMemo } from 'react';
import {
  Background,
  Controls,
  Edge,
  Handle,
  MarkerType,
  MiniMap,
  Node,
  NodeProps,
  Position,
  ReactFlow,
  useReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  PauseCircle,
  PlayCircle,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { GraphNodeId, ScenarioDefinition, SdlcGraphState, StackLayer } from '../types/sdlc';

interface CustomNodeData extends Record<string, unknown> {
  nodeId: GraphNodeId;
  title: string;
  subtitle: string;
  layer: StackLayer;
  isGate?: boolean;
  isShellGate?: boolean;
  status: 'idle' | 'active' | 'completed' | 'skipped' | 'interrupted';
}

function getLayerAccentText(layer: StackLayer): string {
  switch (layer) {
    case 'Layer 1: LangChain':
      return 'text-teal-300';
    case 'Layer 2: LangGraph':
      return 'text-sky-300';
    case 'Layer 3: DeepAgents':
      return 'text-indigo-300';
    case 'Cross-Cutting: LangSmith':
      return 'text-amber-300';
  }
}

function SdlcFlowNode({ data }: NodeProps<Node<CustomNodeData>>) {
  const { title, subtitle, layer, isGate, isShellGate, status } = data;

  const containerStyle =
    status === 'interrupted'
      ? 'border-amber-400 bg-[#1D160B] ring-2 ring-amber-400/25'
      : status === 'active'
        ? 'border-sky-400 bg-[#0F1B2E] ring-2 ring-sky-400/20'
        : status === 'completed'
          ? 'border-emerald-500/50 bg-[#101A1D]'
          : status === 'skipped'
            ? 'border-dashed border-slate-700/70 bg-[#0D111A]/60 opacity-45'
            : 'border-slate-800 bg-[#111622] hover:border-slate-700';

  return (
    <div
      className={`relative w-[224px] rounded-lg border px-3 py-2.5 transition-colors duration-150 ${containerStyle}`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-slate-700 !bg-slate-500"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-slate-700 !bg-slate-500"
      />
      <Handle
        id="right"
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-slate-700 !bg-slate-500"
      />
      <Handle
        id="left-target"
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-slate-700 !bg-slate-500"
      />

      {status === 'interrupted' && (
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-amber-300">
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          <span>HITL interrupt()</span>
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[12px] font-semibold text-slate-100">{title}</div>
          <div className="truncate text-[11px] text-slate-400">{subtitle}</div>
        </div>
        <div className="mt-0.5 shrink-0">
          {status === 'interrupted' ? (
            <PauseCircle className="h-4 w-4 text-amber-400" />
          ) : status === 'active' ? (
            <PlayCircle className="h-4 w-4 text-sky-400" />
          ) : status === 'completed' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : isShellGate ? (
            <Terminal className="h-3.5 w-3.5 text-slate-500" />
          ) : isGate ? (
            <ShieldAlert className="h-3.5 w-3.5 text-slate-500" />
          ) : (
            <GitBranch className="h-3.5 w-3.5 text-slate-600" />
          )}
        </div>
      </div>

      <div className="mt-1.5 flex items-center justify-between border-t border-slate-800/80 pt-1 text-[10px]">
        <span className={`font-medium ${getLayerAccentText(layer)}`}>{layer}</span>
        {status === 'skipped' && <span className="text-slate-500">Skipped</span>}
      </div>
    </div>
  );
}

function SubgraphContainerNode({
  data,
}: NodeProps<Node<{ isSubgraphActive: boolean; selfHealingCount: number }>>) {
  return (
    <div
      className={`h-full w-full rounded-xl border p-3 transition-colors ${
        data.isSubgraphActive
          ? 'border-indigo-500/60 bg-indigo-950/15'
          : 'border-slate-800/90 bg-[#0E131F]/80'
      }`}
    >
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-1.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-200">
          <span>Delegated Coding Assistant Subgraph</span>
          <span className="text-slate-500">·</span>
          <span className="font-normal text-indigo-300">Layer 3: DeepAgents</span>
        </div>
        {data.selfHealingCount > 0 && (
          <span className="font-mono text-[10px] tabular-nums text-amber-300">
            Self-Heal Cycles: {data.selfHealingCount}
          </span>
        )}
      </div>
    </div>
  );
}

const nodeTypes = {
  sdlcNode: SdlcFlowNode,
  subgraphContainer: SubgraphContainerNode,
};

interface InnerGraphProps {
  state: SdlcGraphState;
  scenario: ScenarioDefinition;
  hasActiveInterrupt: boolean;
  onSelectNode: (nodeId: GraphNodeId) => void;
}

function WorkflowGraphInner({
  state,
  scenario,
  hasActiveInterrupt,
  onSelectNode,
}: InnerGraphProps) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    const timer = setTimeout(() => {
      fitView({ padding: 0.14, duration: 250 });
    }, 60);
    return () => clearTimeout(timer);
  }, [state.scenarioId, state.threadId, fitView]);

  const getStatus = (
    nodeId: GraphNodeId
  ): 'idle' | 'active' | 'completed' | 'skipped' | 'interrupted' => {
    if (state.currentNode === nodeId) {
      return hasActiveInterrupt ? 'interrupted' : 'active';
    }
    if (state.skippedNodes.includes(nodeId)) return 'skipped';
    if (state.completedNodes.includes(nodeId)) return 'completed';
    return 'idle';
  };

  const subgraphNodes: GraphNodeId[] = [
    'sub_orchestrator',
    'sub_repo_explorer',
    'sub_coder',
    'sub_verifier',
    'sub_shell_gate',
    'sub_scope_guard',
  ];
  const isSubgraphActive = subgraphNodes.includes(state.currentNode);

  const nodes: Node[] = useMemo(() => {
    return [
      {
        id: 'node_1_triage',
        type: 'sdlcNode',
        position: { x: 145, y: 20 },
        data: {
          nodeId: 'node_1_triage',
          title: 'Node 1: Scope & Risk Triage',
          subtitle: 'Zod Structured Classifier',
          layer: 'Layer 1: LangChain',
          status: getStatus('node_1_triage'),
        },
      },
      {
        id: 'gate_1_app_owner',
        type: 'sdlcNode',
        position: { x: 145, y: 125 },
        data: {
          nodeId: 'gate_1_app_owner',
          title: 'HITL Gate 1: App Owner',
          subtitle: 'Confirm Fast-Track vs Full SDD',
          layer: 'Layer 2: LangGraph',
          isGate: true,
          status: getStatus('gate_1_app_owner'),
        },
      },
      {
        id: 'node_2_arch_review',
        type: 'sdlcNode',
        position: { x: 20, y: 245 },
        data: {
          nodeId: 'node_2_arch_review',
          title: 'Node 2: Arch & Threat Panel',
          subtitle: 'Privacy · Security · Infra',
          layer: 'Layer 3: DeepAgents',
          status: getStatus('node_2_arch_review'),
        },
      },
      {
        id: 'node_2b_remediation',
        type: 'sdlcNode',
        position: { x: 275, y: 245 },
        data: {
          nodeId: 'node_2b_remediation',
          title: 'Node 2b: Remediation Loop',
          subtitle: `Revision #${state.revisionCount}`,
          layer: 'Layer 3: DeepAgents',
          status: getStatus('node_2b_remediation'),
        },
      },
      {
        id: 'gate_2_architect',
        type: 'sdlcNode',
        position: { x: 20, y: 360 },
        data: {
          nodeId: 'gate_2_architect',
          title: 'HITL Gate 2: Architect & InfoSec',
          subtitle: 'Approve / Remediate / Exception',
          layer: 'Layer 2: LangGraph',
          isGate: true,
          status: getStatus('gate_2_architect'),
        },
      },
      {
        id: 'node_2c_commit_adr',
        type: 'sdlcNode',
        position: { x: 20, y: 470 },
        data: {
          nodeId: 'node_2c_commit_adr',
          title: 'Node 2c: Commit ADR-0042.md',
          subtitle: state.adrCommitSha ? `SHA ${state.adrCommitSha}` : 'Save to /docs/adr/',
          layer: 'Layer 3: DeepAgents',
          status: getStatus('node_2c_commit_adr'),
        },
      },
      {
        id: 'coding_subgraph_group',
        type: 'subgraphContainer',
        position: { x: 15, y: 585 },
        style: { width: 495, height: 545 },
        draggable: false,
        selectable: false,
        data: {
          isSubgraphActive,
          selfHealingCount: state.selfHealingAttempts,
        },
      },
      {
        id: 'sub_orchestrator',
        type: 'sdlcNode',
        parentId: 'coding_subgraph_group',
        extent: 'parent',
        position: { x: 18, y: 44 },
        data: {
          nodeId: 'sub_orchestrator',
          title: 'Coding Orchestrator',
          subtitle: 'write_todos Task Planner',
          layer: 'Layer 3: DeepAgents',
          status: getStatus('sub_orchestrator'),
        },
      },
      {
        id: 'sub_repo_explorer',
        type: 'sdlcNode',
        parentId: 'coding_subgraph_group',
        extent: 'parent',
        position: { x: 256, y: 44 },
        data: {
          nodeId: 'sub_repo_explorer',
          title: 'RepoExplorer Sub-Agent',
          subtitle: 'AST & Dependency Scan',
          layer: 'Layer 3: DeepAgents',
          status: getStatus('sub_repo_explorer'),
        },
      },
      {
        id: 'sub_coder',
        type: 'sdlcNode',
        parentId: 'coding_subgraph_group',
        extent: 'parent',
        position: { x: 18, y: 165 },
        data: {
          nodeId: 'sub_coder',
          title: 'Implementation Coder',
          subtitle: 'Scoped Diff & Unit Tests',
          layer: 'Layer 3: DeepAgents',
          status: getStatus('sub_coder'),
        },
      },
      {
        id: 'sub_verifier',
        type: 'sdlcNode',
        parentId: 'coding_subgraph_group',
        extent: 'parent',
        position: { x: 256, y: 165 },
        data: {
          nodeId: 'sub_verifier',
          title: 'Test, Lint & SAST Verifier',
          subtitle: 'LangSmith Sandboxes',
          layer: 'Cross-Cutting: LangSmith',
          status: getStatus('sub_verifier'),
        },
      },
      {
        id: 'sub_shell_gate',
        type: 'sdlcNode',
        parentId: 'coding_subgraph_group',
        extent: 'parent',
        position: { x: 256, y: 295 },
        data: {
          nodeId: 'sub_shell_gate',
          title: 'Nested ShellGate',
          subtitle: 'Prisma DDL ALLOW_ONCE',
          layer: 'Layer 2: LangGraph',
          isShellGate: true,
          status: getStatus('sub_shell_gate'),
        },
      },
      {
        id: 'sub_scope_guard',
        type: 'sdlcNode',
        parentId: 'coding_subgraph_group',
        extent: 'parent',
        position: { x: 18, y: 425 },
        data: {
          nodeId: 'sub_scope_guard',
          title: 'Dynamic ScopeGuard',
          subtitle: state.scopeEscalated ? 'Escalated -> Node 2!' : 'AST Diff Scope Check',
          layer: 'Layer 2: LangGraph',
          status: getStatus('sub_scope_guard'),
        },
      },
      {
        id: 'gate_3_tech_lead',
        type: 'sdlcNode',
        position: { x: 145, y: 1165 },
        data: {
          nodeId: 'gate_3_tech_lead',
          title: 'HITL Gate 3: Tech Lead PR',
          subtitle: 'Verify Diff, SAST & Tests',
          layer: 'Layer 2: LangGraph',
          isGate: true,
          status: getStatus('gate_3_tech_lead'),
        },
      },
      {
        id: 'node_4_release_pack',
        type: 'sdlcNode',
        position: { x: 145, y: 1275 },
        data: {
          nodeId: 'node_4_release_pack',
          title: 'Node 4: Release Evidence',
          subtitle: state.serviceNowCrId || 'Compile ServiceNow CR',
          layer: 'Layer 3: DeepAgents',
          status: getStatus('node_4_release_pack'),
        },
      },
      {
        id: 'gate_4_cab',
        type: 'sdlcNode',
        position: { x: 145, y: 1385 },
        data: {
          nodeId: 'gate_4_cab',
          title: 'HITL Gate 4: CAB Deploy',
          subtitle: 'Production Release Sign-Off',
          layer: 'Layer 2: LangGraph',
          isGate: true,
          status: getStatus('gate_4_cab'),
        },
      },
    ];
  }, [state, hasActiveInterrupt, isSubgraphActive]);

  const edges: Edge[] = useMemo(() => {
    const isCompleted = (id: GraphNodeId) =>
      state.completedNodes.includes(id) || state.currentNode === id;

    const makeEdge = (
      id: string,
      source: string,
      target: string,
      opts?: {
        label?: string;
        active?: boolean;
        dashed?: boolean;
        color?: string;
        sourceHandle?: string;
        targetHandle?: string;
      }
    ): Edge => {
      const stroke = opts?.color || (opts?.active ? '#38BDF8' : '#334155');
      return {
        id,
        source,
        target,
        sourceHandle: opts?.sourceHandle,
        targetHandle: opts?.targetHandle,
        label: opts?.label,
        animated: Boolean(opts?.active),
        labelStyle: { fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' },
        labelBgStyle: { fill: '#0B0F17', fillOpacity: 0.88 },
        style: {
          stroke,
          strokeWidth: opts?.active ? 2 : 1.5,
          strokeDasharray: opts?.dashed ? '5 4' : undefined,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 14,
          height: 14,
        },
      };
    };

    return [
      makeEdge('e1', 'node_1_triage', 'gate_1_app_owner', {
        active: isCompleted('node_1_triage'),
      }),
      makeEdge('e2_full', 'gate_1_app_owner', 'node_2_arch_review', {
        label: 'Full SDD',
        active: !state.fastTrackEligible && isCompleted('node_2_arch_review'),
        dashed: state.fastTrackEligible && !state.scopeEscalated,
      }),
      makeEdge('e2_fast', 'gate_1_app_owner', 'sub_orchestrator', {
        label: 'Fast-Track',
        active: state.fastTrackEligible && isCompleted('sub_orchestrator'),
        dashed: !state.fastTrackEligible,
        color: state.fastTrackEligible ? '#34D399' : '#334155',
        sourceHandle: 'right',
      }),
      makeEdge('e3', 'node_2_arch_review', 'gate_2_architect', {
        active: isCompleted('node_2_arch_review'),
      }),
      makeEdge('e3_rem_out', 'gate_2_architect', 'node_2b_remediation', {
        label: 'Remediate',
        active: state.revisionCount > 0,
        dashed: state.revisionCount === 0,
        color: state.revisionCount > 0 ? '#F59E0B' : '#334155',
        sourceHandle: 'right',
      }),
      makeEdge('e3_rem_back', 'node_2b_remediation', 'node_2_arch_review', {
        active: state.revisionCount > 0,
        dashed: state.revisionCount === 0,
        color: state.revisionCount > 0 ? '#F59E0B' : '#334155',
      }),
      makeEdge('e4', 'gate_2_architect', 'node_2c_commit_adr', {
        label: 'Approve',
        active: isCompleted('node_2c_commit_adr'),
      }),
      makeEdge('e5', 'node_2c_commit_adr', 'sub_orchestrator', {
        active: isCompleted('node_2c_commit_adr') && !state.scopeEscalated,
      }),
      makeEdge('es1', 'sub_orchestrator', 'sub_repo_explorer', {
        active: isCompleted('sub_orchestrator'),
        sourceHandle: 'right',
        targetHandle: 'left-target',
      }),
      makeEdge('es2', 'sub_repo_explorer', 'sub_coder', {
        active: isCompleted('sub_repo_explorer'),
      }),
      makeEdge('es3', 'sub_coder', 'sub_verifier', {
        active: isCompleted('sub_coder'),
        sourceHandle: 'right',
        targetHandle: 'left-target',
      }),
      makeEdge('es_heal', 'sub_verifier', 'sub_coder', {
        label: 'Self-Heal',
        active: state.selfHealingAttempts > 0,
        dashed: state.selfHealingAttempts === 0,
        color: state.selfHealingAttempts > 0 ? '#F59E0B' : '#334155',
      }),
      makeEdge('es_shell', 'sub_verifier', 'sub_shell_gate', {
        label: 'DDL',
        active: scenario.requiresShellGate && isCompleted('sub_shell_gate'),
        dashed: !scenario.requiresShellGate,
        color: scenario.requiresShellGate ? '#F59E0B' : '#334155',
      }),
      makeEdge('es_scope', 'sub_verifier', 'sub_scope_guard', {
        active: isCompleted('sub_scope_guard'),
      }),
      makeEdge('es_escalate', 'sub_scope_guard', 'node_2_arch_review', {
        label: 'Escalate -> Node 2',
        active: state.scopeEscalated,
        dashed: !state.scopeEscalated,
        color: state.scopeEscalated ? '#FB7185' : '#334155',
        targetHandle: 'left-target',
      }),
      makeEdge('e6', 'sub_scope_guard', 'gate_3_tech_lead', {
        active: isCompleted('gate_3_tech_lead'),
      }),
      makeEdge('e7', 'gate_3_tech_lead', 'node_4_release_pack', {
        active: isCompleted('node_4_release_pack'),
      }),
      makeEdge('e8', 'node_4_release_pack', 'gate_4_cab', {
        active: isCompleted('gate_4_cab'),
      }),
    ];
  }, [state, scenario]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={(_evt, node) => {
        if (node.id !== 'coding_subgraph_group') {
          onSelectNode(node.id as GraphNodeId);
        }
      }}
      fitView
      fitViewOptions={{ padding: 0.14 }}
      minZoom={0.45}
      maxZoom={1.35}
      proOptions={{ hideAttribution: true }}
    >
      <Background color="#1E293B" gap={20} size={1} />
      <Controls showInteractive={false} />
      <MiniMap
        nodeColor={(n) => {
          const d = n.data as CustomNodeData | undefined;
          if (!d) return '#1E293B';
          if (d.status === 'interrupted') return '#F59E0B';
          if (d.status === 'active') return '#38BDF8';
          if (d.status === 'completed') return '#10B981';
          return '#334155';
        }}
        maskColor="rgba(11, 15, 23, 0.75)"
      />
    </ReactFlow>
  );
}

export function WorkflowGraphPanel(props: InnerGraphProps) {
  return (
    <div className="flex h-full flex-col bg-[#0B0F17]">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
        <div>
          <h2 className="text-xs font-semibold tracking-tight text-slate-100">
            LangGraph HITL Workflow Topology
          </h2>
          <p className="text-[11px] text-slate-400">
            Click any node to inspect state · Pulsing amber indicates interrupt() pause
          </p>
        </div>
        {props.state.scopeEscalated && (
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Dynamic Scope Escalation Active</span>
          </div>
        )}
      </div>
      <div className="relative flex-1">
        <ReactFlowProvider>
          <WorkflowGraphInner {...props} />
        </ReactFlowProvider>
      </div>
    </div>
  );
}
