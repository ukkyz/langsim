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

  const mermaidSource = `flowchart TB
  subgraph L1["Layer 1: LangChain + Zod Structured Triage"]
    J["Jira Event / Ticket Intake"] --> N1["Node 1: Scope & Risk Triage<br/>withStructuredOutput(Zod)"]
  end

  subgraph L2["Layer 2: LangGraph StateGraph + MemorySaver + HITL interrupt()"]
    N1 --> G1{"HITL Gate 1: App Owner<br/>interrupt()"}
    G1 -->|"Full Governance"| N2
    G1 -.->|"Fast-Track (LOW Risk)"| SUB
    G2{"HITL Gate 2: Architect & InfoSec<br/>interrupt()"} -->|"REQUEST_REMEDIATION"| N2B["Node 2b: Revision Loop"]
    N2B --> N2
    G2 -->|"APPROVE / EXCEPTION"| N2C["Node 2c: Commit ADR-0042.md"]
    SG -->|"Dynamic Scope Escalation"| N2
    SG -->|"Scope Verified"| G3{"HITL Gate 3: Tech Lead PR<br/>interrupt()"}
    G3 --> N4
    G4{"HITL Gate 4: CAB Deploy<br/>interrupt()"} --> ENDNODE["Production Authorized"]
  end

  subgraph L3["Layer 3: DeepAgents + Virtual Filesystem"]
    N2["Node 2: Parallel SDD Panel<br/>Privacy · Security · Infra"] --> G2
    N2C --> SUB
    subgraph SUB["Delegated Coding Assistant Subgraph"]
      ORCH["Lead Coding Orchestrator<br/>write_todos"] --> EXP["RepoExplorer<br/>AST Scan"]
      EXP --> CODER["Implementation Coder<br/>Scoped Diff + Tests"]
      CODER --> VER["Test, Lint & SAST Verifier"]
      VER -->|"Self-Healing Loop"| CODER
      VER -.->|"DDL Command"| SHELL{"ShellGate<br/>interrupt(ALLOW_ONCE)"}
      SHELL --> VER
      VER --> SG["Dynamic ScopeGuard"]
    end
    N4["Node 4: Release Evidence Packager<br/>ServiceNow CHG0094812"] --> G4
  end

  subgraph L4["Cross-Cutting: LangSmith Telemetry & Sandboxes"]
    LS1["Nested Trace Spans & Token Metrics"]
    LS2["LangSmith Sandboxes (tsc, Vitest, Semgrep)"]
    LS3["Immutable Audit Trace URL -> ServiceNow CR"]
  end

  VER -.-> LS2
  N4 -.-> LS3

  classDef activeNode fill:#0C4A6E,stroke:#38BDF8,stroke-width:2px,color:#F8FAFC;
  classDef gateNode fill:#451A03,stroke:#F59E0B,stroke-width:1.5px,color:#FEF3C7;
  class G1,G2,G3,G4,SHELL gateNode;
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
              4-Layer LangChain Unified SDLC Architecture (MermaidJS)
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
