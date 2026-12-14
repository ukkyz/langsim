import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  FastForward,
  GitGraph,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  ShieldCheck,
  StepForward,
} from 'lucide-react';
import { AiEndpointConfigModal } from './components/AiEndpointConfigModal';
import { CustomJiraModal } from './components/CustomJiraModal';
import { ExecutionStreamPanel } from './components/ExecutionStreamPanel';
import { InspectorPanel } from './components/InspectorPanel';
import { MermaidArchitectureModal } from './components/MermaidArchitectureModal';
import { WorkflowGraphPanel } from './components/WorkflowGraphPanel';
import { RustWebPreview } from './components/RustWebPreview';
import { SCENARIO_PRESETS } from './data/scenarios';
import { DEFAULT_AI_ENDPOINT_CONFIG } from './engine/aiClient';
import {
  advanceGraphStep,
  buildCustomScenario,
  createInitialEngineBundle,
  EngineBundle,
  getDefaultScenario,
  restoreCheckpoint,
  resumeFromInterrupt,
} from './engine/sdlcStateMachine';
import {
  AiEndpointConfig,
  CustomJiraInput,
  GraphNodeId,
  ScenarioDefinition,
} from './types/sdlc';

function SimulatorApp() {
  const [selfHealingEnabled, setSelfHealingEnabled] = useState(true);
  const [bundle, setBundle] = useState<EngineBundle>(() =>
    createInitialEngineBundle(getDefaultScenario(), true)
  );
  const [aiConfig, setAiConfig] = useState<AiEndpointConfig>(
    DEFAULT_AI_ENDPOINT_CONFIG
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [isExecutingStep, setIsExecutingStep] = useState(false);
  const [selectedNodeFilter, setSelectedNodeFilter] =
    useState<GraphNodeId | null>(null);

  const [showMermaidModal, setShowMermaidModal] = useState(false);
  const [showEndpointModal, setShowEndpointModal] = useState(false);
  const [showCustomJiraModal, setShowCustomJiraModal] = useState(false);

  const bundleRef = useRef(bundle);
  bundleRef.current = bundle;

  const aiConfigRef = useRef(aiConfig);
  aiConfigRef.current = aiConfig;

  const executingRef = useRef(false);

  const runSingleStep = useCallback(async () => {
    const current = bundleRef.current;
    if (
      executingRef.current ||
      current.activeInterrupt ||
      current.isFinished
    ) {
      return;
    }

    executingRef.current = true;
    setIsExecutingStep(true);
    try {
      const next = await advanceGraphStep(current, aiConfigRef.current);
      setBundle(next);
      if (next.activeInterrupt || next.isFinished) {
        setIsPlaying(false);
      }
    } finally {
      executingRef.current = false;
      setIsExecutingStep(false);
    }
  }, []);

  useEffect(() => {
    if (!isPlaying || bundle.activeInterrupt || bundle.isFinished) {
      return;
    }
    const delayMs = speed === 2 ? 600 : 1200;
    const timer = setTimeout(() => {
      void runSingleStep();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [
    isPlaying,
    speed,
    bundle.state.currentNode,
    bundle.checkpoints.length,
    bundle.activeInterrupt,
    bundle.isFinished,
    runSingleStep,
  ]);

  const handleSelectScenario = (scenario: ScenarioDefinition) => {
    setIsPlaying(false);
    setSelectedNodeFilter(null);
    setBundle(createInitialEngineBundle(scenario, selfHealingEnabled));
  };

  const handleLaunchCustomJira = (input: CustomJiraInput) => {
    const customScenario = buildCustomScenario(input);
    handleSelectScenario(customScenario);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setSelectedNodeFilter(null);
    setBundle(createInitialEngineBundle(bundle.scenarioMeta, selfHealingEnabled));
  };

  const handleToggleSelfHealing = () => {
    const nextVal = !selfHealingEnabled;
    setSelfHealingEnabled(nextVal);
    setBundle((prev) => ({ ...prev, selfHealingEnabled: nextVal }));
  };

  const handleResumeInterrupt = (resumeValue: string, notes: string) => {
    setBundle((prev) => resumeFromInterrupt(prev, resumeValue, notes));
  };

  const handleRestoreCheckpoint = (checkpointId: string) => {
    setIsPlaying(false);
    setBundle((prev) => restoreCheckpoint(prev, checkpointId));
  };

  const modeLabel =
    aiConfig.mode === 'deterministic'
      ? 'Deterministic Sim'
      : aiConfig.mode === 'gemini_server'
        ? `Gemini (${aiConfig.defaultModel})`
        : 'Custom AI Endpoint';

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0B0F17] text-slate-100">
      {/* Top Bar Contract: Brand — Scenario Navigation — Primary View Actions */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-6 border-b border-slate-800 bg-[#0E131E] px-5">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <ShieldCheck className="h-5 w-5 text-sky-400" />
          <h1 className="text-sm font-semibold tracking-tight text-slate-100">
            LangSim Rust Control Room
          </h1>
          <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-indigo-300">
            Rust port
          </span>
        </div>

        <nav className="flex items-center gap-1 overflow-x-auto">
          {SCENARIO_PRESETS.map((preset) => {
            const active = bundle.scenarioMeta.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectScenario(preset)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-sky-500/15 text-sky-300'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowCustomJiraModal(true)}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              bundle.scenarioMeta.id === 'custom_jira'
                ? 'bg-sky-500/15 text-sky-300'
                : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Custom Jira</span>
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowEndpointModal(true)}
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#111622] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Settings2 className="h-3.5 w-3.5 text-sky-400" />
            <span>AI Endpoint: {modeLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMermaidModal(true)}
            className="flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            <GitGraph className="h-3.5 w-3.5" />
            <span>Rust Stack Map</span>
          </button>
          <a
            href="/rust"
            className="flex items-center gap-1.5 rounded-md border border-orange-400/25 bg-orange-400/[0.08] px-3 py-1.5 text-xs font-medium text-orange-200 hover:bg-orange-400/[0.14] whitespace-nowrap shrink-0"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>Rust Web Preview</span>
          </a>
        </div>
      </header>

      {/* Simulation Controls & Context Strip */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-[#0B0F17] px-5 py-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={Boolean(bundle.activeInterrupt) || bundle.isFinished}
            onClick={() => setIsPlaying((p) => !p)}
            className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={
              isPlaying ||
              isExecutingStep ||
              Boolean(bundle.activeInterrupt) ||
              bundle.isFinished
            }
            onClick={() => void runSingleStep()}
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#111622] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <StepForward className="h-3.5 w-3.5 text-sky-400" />
            <span>Step Forward</span>
          </button>

          <div className="flex items-center rounded-md border border-slate-800 bg-[#111622] p-0.5">
            {([1, 2] as const).map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setSpeed(val)}
                className={`flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  speed === val
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {val === 2 && <FastForward className="h-3 w-3" />}
                <span>{val}x</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleToggleSelfHealing}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selfHealingEnabled
                ? 'border-indigo-500/40 bg-indigo-950/30 text-indigo-200'
                : 'border-slate-800 bg-[#111622] text-slate-400'
            }`}
          >
            Self-Healing Loop: {selfHealingEnabled ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#111622] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-slate-100 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>

        {/* Quiet Unboxed Scenario Metadata */}
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-mono font-medium text-slate-200">
            {bundle.state.ticketKey}
          </span>
          <span aria-hidden="true">·</span>
          <span className="max-w-[260px] truncate text-slate-300">
            {bundle.scenarioMeta.badgeText}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Step {bundle.checkpoints.length - 1}
          </span>
          {bundle.activeInterrupt && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-amber-300">
                Paused at HITL Gate
              </span>
            </>
          )}
        </div>
      </div>

      {/* Main 3-Panel IDE Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-800 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <section className="min-h-[380px] lg:col-span-4 lg:min-h-0">
          <WorkflowGraphPanel
            state={bundle.state}
            scenario={bundle.scenarioMeta}
            hasActiveInterrupt={Boolean(bundle.activeInterrupt)}
            onSelectNode={(nodeId) => setSelectedNodeFilter(nodeId)}
          />
        </section>

        <section className="min-h-[400px] lg:col-span-4 lg:min-h-0">
          <ExecutionStreamPanel
            logs={bundle.logs}
            todos={bundle.state.todos}
            activeInterrupt={bundle.activeInterrupt}
            isExecutingStep={isExecutingStep}
            isFinished={bundle.isFinished}
            onResumeInterrupt={handleResumeInterrupt}
          />
        </section>

        <section className="min-h-[400px] lg:col-span-4 lg:min-h-0">
          <InspectorPanel
            state={bundle.state}
            checkpoints={bundle.checkpoints}
            files={bundle.files}
            traces={bundle.traces}
            selectedNodeFilter={selectedNodeFilter}
            onClearNodeFilter={() => setSelectedNodeFilter(null)}
            onRestoreCheckpoint={handleRestoreCheckpoint}
          />
        </section>
      </main>

      {/* Modals */}
      <MermaidArchitectureModal
        isOpen={showMermaidModal}
        onClose={() => setShowMermaidModal(false)}
        currentNode={bundle.state.currentNode}
        fastTrackEligible={bundle.state.fastTrackEligible}
        scopeEscalated={bundle.state.scopeEscalated}
      />

      <AiEndpointConfigModal
        isOpen={showEndpointModal}
        config={aiConfig}
        onSave={setAiConfig}
        onClose={() => setShowEndpointModal(false)}
      />

      <CustomJiraModal
        isOpen={showCustomJiraModal}
        onClose={() => setShowCustomJiraModal(false)}
        onLaunch={handleLaunchCustomJira}
      />
    </div>
  );
}

export default function App() {
  return window.location.pathname === '/simulator' ? <SimulatorApp /> : <RustWebPreview />;
}
