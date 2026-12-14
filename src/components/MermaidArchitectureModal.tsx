import { useEffect, useId, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { Code2, Copy, Check, X } from 'lucide-react';
import { GraphNodeId } from '../types/sdlc';

interface MermaidArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentNode: GraphNodeId;
  fastTrackEligible: boolean;
  scopeEscalated: boolean;
}

export function MermaidArchitectureModal({
  isOpen,
  onClose,
  currentNode,
  fastTrackEligible,
  scopeEscalated,
}: MermaidArchitectureModalProps) {
  const reactId = useId().replace(/:/g, '');
  const svgContainerRef = useRef<HTMLDivElement | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [copied, setCopied] = useState(false);

  const mermaidSource = `flowchart LR
  subgraph WEB["Web application"]
    UI["React + TypeScript control room"] --> LARAVEL["Laravel Rust<br/>Inertia · HTTP · validation"]
  end

  subgraph CORE["LangSim Rust engine"]
    LARAVEL --> ENGINE["Typed workflow state<br/>checkpoints · HITL · audit"]
    ENGINE --> STORE[("SQLite / PostgreSQL")]
  end

  subgraph AGENTS["Rig agent runtime"]
    ENGINE --> ROUTER["Role router + skills"]
    ROUTER --> TRIAGE["Triage agent"]
    ROUTER --> REVIEW["Parallel review panel<br/>Privacy · Security · Infra"]
    ROUTER --> CODER["Implementation + verifier"]
    ROUTER --> RELEASE["Release evidence agent"]
    ROUTER -. "thread memory" .-> MEMORY[("Rig conversation store")]
    ROUTER -. "provider API" .-> LLM["OpenAI-compatible / hosted LLM"]
  end

  subgraph VIS["Bevy visualization runtime"]
    ENGINE -. "workflow events" .-> GRAPH["2D workflow graph"]
    ENGINE -. "agent status" .-> OFFICE["3D agent office"]
  end

  GATES{"Human approval gates"} --> ENGINE
  ENGINE --> GATES

  classDef rust fill:#172554,stroke:#60A5FA,stroke-width:2px,color:#F8FAFC;
  classDef agent fill:#1E1B4B,stroke:#818CF8,color:#F8FAFC;
  classDef gate fill:#451A03,stroke:#F59E0B,stroke-width:2px,color:#FEF3C7;
  class LARAVEL,ENGINE,STORE rust;
  class ROUTER,TRIAGE,REVIEW,CODER,RELEASE,MEMORY,LLM agent;
  class GATES gate;
`;

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      securityLevel: 'strict',
      flowchart: {
        useMaxWidth: true,
        htmlLabels: true,
        curve: 'basis',
      },
      themeVariables: {
        darkMode: true,
        background: '#0B0F17',
        primaryColor: '#1E293B',
        primaryTextColor: '#E2E8F0',
        primaryBorderColor: '#475569',
        lineColor: '#64748B',
        secondaryColor: '#0F172A',
        tertiaryColor: '#111827',
        fontFamily: 'DM Sans, sans-serif',
      },
    });

    mermaid
      .render(`mermaid_arch_${reactId}`, mermaidSource)
      .then(({ svg }) => {
        if (!cancelled) {
          setSvgMarkup(svg);
          setRenderError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Failed to render Mermaid chart');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, reactId, mermaidSource]);

  useEffect(() => {
    const container = svgContainerRef.current;
    if (!container || !svgMarkup || showSource) return;
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const svgEl = doc.documentElement;
    if (svgEl && svgEl.tagName.toLowerCase() === 'svg') {
      const imported = document.importNode(svgEl, true);
      container.replaceChildren(imported);
    }
  }, [svgMarkup, showSource, isOpen]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(mermaidSource);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0F1420]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              LangSim Rust Runtime Architecture (Laravel · Rig · Bevy)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Active Node: <span className="font-mono text-sky-300">{currentNode}</span>
              {' · '}
              Route:{' '}
              <span className="text-slate-200">
                {scopeEscalated
                  ? 'Retroactive Scope Escalation'
                  : fastTrackEligible
                    ? 'Fast-Track Governance'
                    : 'Full 4-Gate Governance'}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSource((v) => !v)}
              className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>{showSource ? 'View Rendered Chart' : 'View Mermaid Source'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Source'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Architecture Modal"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-6">
          {showSource ? (
            <pre className="overflow-auto rounded-lg border border-slate-800 bg-[#0B0F17] p-4 font-mono text-xs leading-relaxed text-slate-200">
              {mermaidSource}
            </pre>
          ) : renderError ? (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/20 p-4 text-xs text-rose-200">
              {renderError}
            </div>
          ) : svgMarkup ? (
            <div
              ref={svgContainerRef}
              className="flex min-h-[420px] items-center justify-center rounded-lg border border-slate-800/80 bg-[#0B0F17] p-4 [&_svg]:max-h-[68vh] [&_svg]:w-full"
            />
          ) : (
            <div className="flex h-64 items-center justify-center text-xs text-slate-400">
              Rendering Mermaid architecture graph...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
