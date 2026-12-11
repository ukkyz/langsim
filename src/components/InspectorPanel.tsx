import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  FileCode2,
  FileText,
  History,
  PauseCircle,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  CheckpointSnapshot,
  GraphNodeId,
  SdlcGraphState,
  StackLayer,
  TraceSpan,
  VirtualFile,
} from '../types/sdlc';

interface InspectorPanelProps {
  state: SdlcGraphState;
  checkpoints: CheckpointSnapshot[];
  files: VirtualFile[];
  traces: TraceSpan[];
  selectedNodeFilter: GraphNodeId | null;
  onClearNodeFilter: () => void;
  onRestoreCheckpoint: (checkpointId: string) => void;
}

type TabKey = 'state' | 'files' | 'traces';

function getLayerTextColor(layer: StackLayer): string {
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

export function InspectorPanel({
  state,
  checkpoints,
  files,
  traces,
  selectedNodeFilter,
  onClearNodeFilter,
  onRestoreCheckpoint,
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('state');
  const [selectedFilePath, setSelectedFilePath] = useState<string>(
    files[0]?.path || ''
  );

  useEffect(() => {
    if (files.length > 0 && !files.some((f) => f.path === selectedFilePath)) {
      setSelectedFilePath(files[files.length - 1].path);
    } else if (files.length > 0) {
      // Auto-focus newly generated artifact (ADR, Diff, CR) when added
      const latest = files[files.length - 1];
      if (
        latest.path.includes('ADR-0042') ||
        latest.path.includes('scoped-change.diff') ||
        latest.path.includes('CHG')
      ) {
        setSelectedFilePath(latest.path);
      }
    }
  }, [files.length]);

  const activeFile =
    files.find((f) => f.path === selectedFilePath) || files[files.length - 1];

  const totalTokens = traces.reduce((acc, s) => acc + s.tokensIn + s.tokensOut, 0);
  const totalDurationMs = traces.reduce((acc, s) => acc + s.durationMs, 0);
  const maxSpanEnd = Math.max(
    1,
    ...traces.map((s) => s.startTimeMs + s.durationMs)
  );

  const visibleTraces = selectedNodeFilter
    ? traces.filter(
        (t) => t.nodeId === selectedNodeFilter || t.spanId === 'span_root'
      )
    : traces;

  return (
    <div className="flex h-full flex-col bg-[#0B0F17]">
      {/* Tab Bar */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3 pt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('state')}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'state'
                ? 'border-sky-400 text-slate-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            State & Checkpoints
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('files')}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'files'
                ? 'border-sky-400 text-slate-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Virtual FS ({files.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('traces')}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'traces'
                ? 'border-sky-400 text-slate-100'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            LangSmith Traces ({traces.length})
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'state' && (
          <div className="space-y-5">
            {/* Key State Summary Strip */}
            <div className="grid grid-cols-2 gap-2 border-b border-slate-800 pb-4 text-xs">
              <div>
                <div className="text-[11px] text-slate-400">Change Type & Risk</div>
                <div className="mt-0.5 font-mono font-medium text-slate-100">
                  {state.classifiedChangeType || 'Pending'} · {state.riskTier || 'TBD'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Routing Mode</div>
                <div className="mt-0.5 font-medium text-slate-100">
                  {state.scopeEscalated
                    ? 'Escalated (Retroactive ADR)'
                    : state.fastTrackEligible
                      ? 'Fast-Track Bypass'
                      : 'Full Governance'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">ADR Commit / PR Diff</div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-200">
                  {state.adrCommitSha || 'none'} / {state.prDiffSha || 'none'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Approvals & Revisions</div>
                <div className="mt-0.5 font-mono tabular-nums text-slate-200">
                  {state.approvals.length} signed · {state.revisionCount} rev
                </div>
              </div>
            </div>

            {/* MemorySaver Time-Travel Checkpoints */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <History className="h-3.5 w-3.5 text-sky-400" />
                  <span>MemorySaver Time-Travel Checkpoints</span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {checkpoints.length} saved
                </span>
              </div>

              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {checkpoints.map((ckpt, idx) => {
                  const isCurrent = idx === checkpoints.length - 1;
                  return (
                    <div
                      key={ckpt.checkpointId}
                      className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-[11px] ${
                        isCurrent
                          ? 'border-sky-500/40 bg-sky-950/20'
                          : 'border-slate-800 bg-[#111622]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono tabular-nums text-slate-400">
                            {ckpt.checkpointId}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="truncate font-medium text-slate-200">
                            {ckpt.nodeLabel}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] tabular-nums text-slate-500">
                          {ckpt.timestamp} · {ckpt.status}
                        </div>
                      </div>
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => onRestoreCheckpoint(ckpt.checkpointId)}
                          className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-sky-500/50 hover:text-sky-200 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Restore</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live JSON State Tree */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">
                  Live SdlcGraphState JSON
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  thread: {state.threadId}
                </span>
              </div>
              <pre className="max-h-[340px] overflow-auto rounded-lg border border-slate-800 bg-[#111622] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                {JSON.stringify(state, null, 2)}
              </pre>
            </div>
          </div>
        )}

        {activeTab === 'files' && (
          <div className="flex h-full flex-col gap-3">
            {/* Virtual Filesystem Selector */}
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-slate-400">
                Virtual Filesystem Artifacts
              </div>
              <div className="flex flex-wrap gap-1.5">
                {files.map((file) => {
                  const active = activeFile?.path === file.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedFilePath(file.path)}
                      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-sky-500/60 bg-sky-950/30 text-sky-200'
                          : 'border-slate-800 bg-[#111622] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {file.language === 'diff' ? (
                        <FileCode2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <FileText className="h-3.5 w-3.5 text-indigo-400" />
                      )}
                      <span>{file.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeFile ? (
              <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-800 bg-[#111622]">
                <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-[11px]">
                  <span className="font-mono text-slate-300">{activeFile.path}</span>
                  {activeFile.commitSha && (
                    <span className="font-mono text-emerald-300">
                      commit {activeFile.commitSha}
                    </span>
                  )}
                </div>

                <div className="flex-1 overflow-auto p-3 font-mono text-[11px] leading-relaxed">
                  {activeFile.language === 'diff' ? (
                    <div className="space-y-0.5">
                      {activeFile.content.split('\n').map((line, i) => {
                        const lineClass = line.startsWith('+') && !line.startsWith('+++')
                          ? 'bg-emerald-950/40 text-emerald-300'
                          : line.startsWith('-') && !line.startsWith('---')
                            ? 'bg-rose-950/40 text-rose-300'
                            : line.startsWith('@@') || line.startsWith('diff --git')
                              ? 'text-sky-300 font-semibold'
                              : 'text-slate-300';
                        return (
                          <div key={i} className={`whitespace-pre px-2 py-0.5 ${lineClass}`}>
                            {line || ' '}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <pre className="whitespace-pre-wrap text-slate-200">
                      {activeFile.content}
                    </pre>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-800 bg-[#111622] p-6 text-center text-xs text-slate-400">
                No virtual filesystem artifacts generated yet. Step through the graph to produce reports, ADRs, and code diffs.
              </div>
            )}
          </div>
        )}

        {activeTab === 'traces' && (
          <div className="space-y-4">
            {/* Trace Summary Metrics */}
            <div className="grid grid-cols-3 gap-2 border-b border-slate-800 pb-3 text-xs">
              <div>
                <div className="text-[11px] text-slate-400">Total Spans</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-100">
                  {traces.length}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Cumulative Latency</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-100">
                  {(totalDurationMs / 1000).toFixed(2)}s
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Total Tokens</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-100">
                  {totalTokens.toLocaleString()}
                </div>
              </div>
            </div>

            {selectedNodeFilter && (
              <div className="flex items-center justify-between rounded-md border border-sky-500/30 bg-sky-950/20 px-3 py-1.5 text-[11px] text-sky-200">
                <span>
                  Filtered by node: <span className="font-mono">{selectedNodeFilter}</span>
                </span>
                <button
                  type="button"
                  onClick={onClearNodeFilter}
                  className="text-sky-300 underline hover:text-sky-100"
                >
                  Show all
                </button>
              </div>
            )}

            {/* Nested Trace Span Tree */}
            <div className="space-y-2">
              {visibleTraces.map((span) => {
                const isChild = span.parentSpanId && span.parentSpanId !== 'span_root';
                const isRoot = span.parentSpanId === null;
                const indentClass = isRoot ? '' : isChild ? 'ml-6' : 'ml-3';
                const leftPct = Math.min(92, Math.round((span.startTimeMs / maxSpanEnd) * 100));
                const widthPct = Math.max(
                  6,
                  Math.min(100 - leftPct, Math.round((span.durationMs / maxSpanEnd) * 100))
                );

                return (
                  <div
                    key={span.spanId}
                    className={`${indentClass} rounded-md border border-slate-800 bg-[#111622] p-2.5 text-[11px]`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {span.status === 'success' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : span.status === 'paused' ? (
                          <PauseCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        ) : span.status === 'error' ? (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                        ) : (
                          <Activity className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                        )}
                        <span className="truncate font-medium text-slate-100">
                          {span.name}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] tabular-nums text-slate-400">
                        <Clock className="h-3 w-3" />
                        <span>{span.durationMs}ms</span>
                      </div>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span className={getLayerTextColor(span.layer)}>{span.layer}</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {span.model} · {span.endpoint} · {span.tokensIn + span.tokensOut} tok
                      </span>
                    </div>

                    {/* Waterfall Timing Bar */}
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
                      <div
                        className={`h-full rounded-full ${
                          span.status === 'error'
                            ? 'bg-rose-500'
                            : span.status === 'paused'
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                        }`}
                        style={{
                          marginLeft: `${leftPct}%`,
                          width: `${widthPct}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {state.langSmithAuditUrl && (
              <div className="rounded-md border border-slate-800 bg-[#111622] p-3 text-[11px]">
                <div className="font-medium text-slate-300">Immutable Audit Trace URI</div>
                <div className="mt-1 break-all font-mono text-[10px] text-amber-300">
                  {state.langSmithAuditUrl}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
