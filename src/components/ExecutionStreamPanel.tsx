import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Info,
  Layers,
  ListTodo,
  PauseCircle,
  Send,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  ExecutionLogEntry,
  InterruptPayload,
  StackLayer,
  TodoItem,
} from '../types/sdlc';

interface ExecutionStreamPanelProps {
  logs: ExecutionLogEntry[];
  todos: TodoItem[];
  activeInterrupt: InterruptPayload | null;
  isExecutingStep: boolean;
  isFinished: boolean;
  onResumeInterrupt: (resumeValue: string, notes: string) => void;
}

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

export function ExecutionStreamPanel({
  logs,
  todos,
  activeInterrupt,
  isExecutingStep,
  isFinished,
  onResumeInterrupt,
}: ExecutionStreamPanelProps) {
  const [notes, setNotes] = useState('');
  const [showPayloadJson, setShowPayloadJson] = useState(true);
  const [showLegend, setShowLegend] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const streamEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeInterrupt) {
      setNotes(activeInterrupt.defaultNotes);
      setNotesError(null);
    }
  }, [activeInterrupt?.interruptId]);

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs.length]);

  const handleActionClick = (resumeValue: string) => {
    if (!notes.trim()) {
      setNotesError('Reviewer rationale is required before dispatching Command({ resume }).');
      return;
    }
    setNotesError(null);
    onResumeInterrupt(resumeValue, notes.trim());
  };

  return (
    <div className="flex h-full flex-col bg-[#0E131E]">
      {/* Panel Header + Collapsible Stack Architecture Legend */}
      <div className="border-b border-slate-800 px-4 py-2.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold tracking-tight text-slate-100">
              Live Execution Stream & HITL Gate Drawer
            </h2>
            <p className="text-[11px] text-slate-400">
              Agent reasoning, DeepAgents todos, sandbox output, and interrupt() payloads
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowLegend((v) => !v)}
            className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#111622] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-700 hover:text-slate-100 whitespace-nowrap shrink-0"
          >
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            <span>Stack Legend</span>
            {showLegend ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </button>
        </div>

        {showLegend && (
          <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] sm:grid-cols-2">
            <div>
              <span className="font-semibold text-teal-300">Layer 1: LangChain</span>
              <span className="text-slate-400">
                {' — '}Structured Zod triage classifier & model/endpoint invocation abstraction.
              </span>
            </div>
            <div>
              <span className="font-semibold text-sky-300">Layer 2: LangGraph</span>
              <span className="text-slate-400">
                {' — '}Stateful orchestration, MemorySaver checkpoints, HITL interrupt() & ScopeGuard.
              </span>
            </div>
            <div>
              <span className="font-semibold text-indigo-300">Layer 3: DeepAgents</span>
              <span className="text-slate-400">
                {' — '}Parallel specialist sub-agents, write_todos planner, and Virtual Filesystem.
              </span>
            </div>
            <div>
              <span className="font-semibold text-amber-300">Cross-Cutting: LangSmith</span>
              <span className="text-slate-400">
                {' — '}Nested trace telemetry, Sandboxes verification, and immutable ServiceNow audit links.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Active HITL Interrupt Drawer */}
      {activeInterrupt && (
        <div className="border-b border-amber-500/40 bg-[#1A150C] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <PauseCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-amber-200">
                    {activeInterrupt.gateTitle}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-amber-300/90">{activeInterrupt.reviewerRole}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {activeInterrupt.summary}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPayloadJson((v) => !v)}
              className="shrink-0 rounded border border-amber-500/30 bg-amber-950/40 px-2 py-1 font-mono text-[10px] text-amber-200 hover:bg-amber-950/70"
            >
              {showPayloadJson ? 'Hide interrupt()' : 'Show interrupt()'}
            </button>
          </div>

          {showPayloadJson && (
            <pre className="mt-3 max-h-36 overflow-auto rounded-md border border-amber-500/20 bg-[#0B0F17] p-2.5 font-mono text-[11px] leading-relaxed text-amber-100/90">
              {`interrupt(${JSON.stringify(activeInterrupt.payloadJson, null, 2)})`}
            </pre>
          )}

          <div className="mt-3">
            <label
              htmlFor="hitl-reviewer-notes"
              className="block text-[11px] font-medium text-slate-300"
            >
              Reviewer Notes / Rationale (Required for Audit Trail)
            </label>
            <textarea
              id="hitl-reviewer-notes"
              rows={2}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                if (notesError) setNotesError(null);
              }}
              placeholder="Enter compliance rationale or approval conditions..."
              className="mt-1 w-full rounded-md border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            {notesError && (
              <p className="mt-1 text-[11px] text-rose-400">{notesError}</p>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {activeInterrupt.actions.map((act) => {
              const btnClass =
                act.variant === 'primary'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500 border-emerald-500'
                  : act.variant === 'warning'
                    ? 'bg-amber-600/20 text-amber-200 hover:bg-amber-600/35 border-amber-500/50'
                    : act.variant === 'danger'
                      ? 'bg-rose-600/20 text-rose-200 hover:bg-rose-600/35 border-rose-500/50'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700';
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => handleActionClick(act.resumeValue)}
                  className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${btnClass}`}
                >
                  <Send className="h-3 w-3" />
                  <span>{act.label}</span>
                  <span className="font-mono text-[10px] opacity-80">
                    ({act.resumeValue})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Subgraph write_todos Tracker */}
      {todos.length > 0 && (
        <div className="border-b border-slate-800 bg-[#101624] px-4 py-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold text-indigo-200">
              <ListTodo className="h-3.5 w-3.5 text-indigo-400" />
              <span>DeepAgents Coding Orchestrator · write_todos</span>
            </div>
            <span className="font-mono tabular-nums text-slate-400">
              {todos.filter((t) => t.status === 'completed').length}/{todos.length} complete
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {todos.map((todo) => (
              <div
                key={todo.id}
                className="flex items-center justify-between gap-2 rounded border border-slate-800/80 bg-[#0B0F17] px-2.5 py-1 text-[11px]"
              >
                <span className="truncate text-slate-200">{todo.label}</span>
                <span
                  className={`shrink-0 font-mono text-[10px] ${
                    todo.status === 'completed'
                      ? 'text-emerald-400'
                      : todo.status === 'in_progress'
                        ? 'text-sky-400'
                        : todo.status === 'blocked'
                          ? 'text-amber-400'
                          : 'text-slate-500'
                  }`}
                >
                  {todo.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Chronological Execution Logs */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <div className="space-y-2.5">
          {logs.map((entry) => {
            const borderColor =
              entry.level === 'interrupt'
                ? 'border-amber-500/40 bg-amber-950/15'
                : entry.level === 'error'
                  ? 'border-rose-500/40 bg-rose-950/15'
                  : entry.level === 'warning'
                    ? 'border-amber-500/30 bg-[#161510]'
                    : entry.level === 'success'
                      ? 'border-emerald-500/30 bg-[#0E1818]'
                      : 'border-slate-800/90 bg-[#111622]';

            return (
              <div
                key={entry.id}
                className={`rounded-lg border px-3 py-2.5 text-xs ${borderColor}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono tabular-nums text-slate-500">
                      {entry.timestamp}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="font-semibold text-slate-100">
                      {entry.agentName}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className={`font-medium ${getLayerTextColor(entry.layer)}`}>
                      {entry.layer}
                    </span>
                  </div>

                  {(entry.modelUsed || entry.latencyMs) && (
                    <div className="flex items-center gap-2 font-mono text-[10px] tabular-nums text-slate-400">
                      {entry.modelUsed && <span>{entry.modelUsed}</span>}
                      {entry.latencyMs && <span>{entry.latencyMs}ms</span>}
                      {entry.tokens && <span>{entry.tokens} tok</span>}
                    </div>
                  )}
                </div>

                <div className="mt-1.5 flex items-start gap-2">
                  <span className="mt-0.5 shrink-0">
                    {entry.level === 'interrupt' ? (
                      <PauseCircle className="h-3.5 w-3.5 text-amber-400" />
                    ) : entry.level === 'error' ? (
                      <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                    ) : entry.level === 'success' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : entry.level === 'tool' ? (
                      <Wrench className="h-3.5 w-3.5 text-indigo-400" />
                    ) : entry.level === 'reasoning' ? (
                      <Cpu className="h-3.5 w-3.5 text-sky-400" />
                    ) : entry.level === 'warning' ? (
                      <Terminal className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <Info className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="leading-relaxed text-slate-200">{entry.message}</p>
                    {entry.detail && (
                      <div className="mt-2 rounded border border-slate-800 bg-[#0B0F17] p-2.5 text-[11px] leading-relaxed text-slate-300">
                        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                          <span>Live AI Endpoint Output</span>
                          {entry.endpointUsed && (
                            <span className="font-mono">{entry.endpointUsed}</span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap">{entry.detail}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {isExecutingStep && (
            <div className="rounded-lg border border-sky-500/30 bg-sky-950/15 px-3 py-2.5 text-xs text-sky-200">
              Executing next graph node and recording checkpoint...
            </div>
          )}

          {isFinished && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/20 px-3 py-2.5 text-xs text-emerald-200">
              SDLC StateGraph completed. All audit evidence, diffs, and ServiceNow Change Request records are available in the Inspector tabs.
            </div>
          )}

          <div ref={streamEndRef} />
        </div>
      </div>
    </div>
  );
}
