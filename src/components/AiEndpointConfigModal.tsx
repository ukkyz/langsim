import { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Globe, Server, X, AlertCircle, Play } from 'lucide-react';
import {
  AgentGroupKey,
  AiEndpointConfig,
  AiExecutionMode,
  EndpointProtocol,
} from '../types/sdlc';
import { DEFAULT_AI_ENDPOINT_CONFIG, invokeConfiguredAiEndpoint } from '../engine/aiClient';

interface AiEndpointConfigModalProps {
  isOpen: boolean;
  config: AiEndpointConfig;
  onSave: (next: AiEndpointConfig) => void;
  onClose: () => void;
}

const AGENT_GROUPS: { key: AgentGroupKey; label: string; description: string }[] = [
  {
    key: 'triage',
    label: 'Node 1: Scope & Risk Triage',
    description: 'LangChain + Zod structured risk classifier',
  },
  {
    key: 'architecture',
    label: 'Node 2: Architecture & Threat Panel',
    description: 'DeepAgents Privacy, Security & Infra sub-agents',
  },
  {
    key: 'coding',
    label: 'Coding Assistant Subgraph',
    description: 'Orchestrator, RepoExplorer, Implementation Coder',
  },
  {
    key: 'release',
    label: 'Node 4: Release Evidence Packager',
    description: 'ServiceNow CR summary & audit compiler',
  },
];

export function AiEndpointConfigModal({
  isOpen,
  config,
  onSave,
  onClose,
}: AiEndpointConfigModalProps) {
  const [draft, setDraft] = useState<AiEndpointConfig>(config);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [testResult, setTestResult] = useState<{
    status: 'idle' | 'testing' | 'ok' | 'error';
    message: string;
  }>({ status: 'idle', message: '' });

  useEffect(() => {
    if (!isOpen) return;
    setDraft(structuredClone(config));
    setTestResult({ status: 'idle', message: '' });
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { geminiConfigured?: boolean }) => {
        setGeminiConfigured(Boolean(d.geminiConfigured));
      })
      .catch(() => setGeminiConfigured(false));
  }, [isOpen, config]);

  if (!isOpen) return null;

  const handleModeChange = (mode: AiExecutionMode) => {
    setDraft((prev) => ({
      ...prev,
      mode,
      defaultEndpointUrl:
        mode === 'gemini_server'
          ? '/api/ai/reason'
          : prev.defaultEndpointUrl === '/api/ai/reason'
            ? 'https://api.example.com/v1/chat/completions'
            : prev.defaultEndpointUrl,
      defaultProtocol:
        mode === 'gemini_server'
          ? 'gemini-proxy'
          : prev.defaultProtocol === 'gemini-proxy'
            ? 'openai-compatible'
            : prev.defaultProtocol,
      defaultModel:
        mode === 'gemini_server'
          ? 'gemini-4-hydrogen'
          : prev.defaultModel,
    }));
  };

  const handleTestEndpoint = async () => {
    if (draft.mode === 'deterministic') {
      setTestResult({
        status: 'ok',
        message: 'Deterministic Simulation Engine is active and ready (0ms local latency).',
      });
      return;
    }

    setTestResult({ status: 'testing', message: 'Sending test reasoning prompt...' });
    const res = await invokeConfiguredAiEndpoint({
      config: draft,
      agentGroup: 'triage',
      agentRole: 'Connectivity Probe',
      nodeId: 'health_check',
      systemInstruction: 'Reply with a single short confirmation sentence.',
      prompt: 'Confirm SDLC governance endpoint readiness.',
    });

    if (!res) {
      setTestResult({ status: 'error', message: 'No response returned.' });
    } else if (res.error) {
      setTestResult({ status: 'error', message: res.error });
    } else {
      setTestResult({
        status: 'ok',
        message: `Connected (${res.model} @ ${res.endpointUsed} · ${res.latencyMs}ms): "${res.text.slice(0, 120)}"`,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0F1420]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              AI Execution & Custom Endpoint Configuration
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Choose deterministic simulation, server-side Gemini, or custom per-agent AI API endpoints
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Endpoint Configuration"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Execution Mode Selector */}
          <div>
            <div className="mb-2 font-semibold text-slate-200">Execution Mode</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => handleModeChange('deterministic')}
                className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                  draft.mode === 'deterministic'
                    ? 'border-sky-400 bg-sky-950/30'
                    : 'border-slate-800 bg-[#111622] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <Cpu className="h-4 w-4 text-sky-400" />
                  <span>Deterministic Sim</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Zero-config local state machine with realistic SDLC traces & diffs.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('gemini_server')}
                className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                  draft.mode === 'gemini_server'
                    ? 'border-sky-400 bg-sky-950/30'
                    : 'border-slate-800 bg-[#111622] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <Server className="h-4 w-4 text-emerald-400" />
                  <span>Server Gemini API</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Uses /api/ai/reason via @google/genai ({geminiConfigured ? 'Key Ready' : 'Requires Secret'}).
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('custom_endpoint')}
                className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                  draft.mode === 'custom_endpoint'
                    ? 'border-sky-400 bg-sky-950/30'
                    : 'border-slate-800 bg-[#111622] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <Globe className="h-4 w-4 text-indigo-400" />
                  <span>Custom AI Endpoint</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Point agents or sub-agents to OpenAI-compatible or LangServe URLs.
                </p>
              </button>
            </div>
          </div>

          {/* Default Endpoint Settings */}
          {draft.mode !== 'deterministic' && (
            <div className="space-y-3 rounded-lg border border-slate-800 bg-[#111622] p-4">
              <div className="font-semibold text-slate-200">
                Default Agent Endpoint Configuration
              </div>

              {draft.mode === 'gemini_server' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] text-slate-400">
                      Server Route (Read-Only)
                    </label>
                    <input
                      type="text"
                      readOnly
                      value="/api/ai/reason"
                      className="mt-1 w-full rounded border border-slate-800 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400">
                      Gemini Model
                    </label>
                    <select
                      value={draft.defaultModel}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, defaultModel: e.target.value }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100 focus:border-sky-400 focus:outline-none"
                    >
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                      <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-400">
                        Custom AI API Endpoint URL
                      </label>
                      <input
                        type="url"
                        value={draft.defaultEndpointUrl}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            defaultEndpointUrl: e.target.value,
                          }))
                        }
                        placeholder="https://llm-gateway.corp.internal/v1/chat/completions"
                        className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100 focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400">
                        Protocol Format
                      </label>
                      <select
                        value={draft.defaultProtocol}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            defaultProtocol: e.target.value as EndpointProtocol,
                          }))
                        }
                        className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-slate-100 focus:border-sky-400 focus:outline-none"
                      >
                        <option value="openai-compatible">OpenAI-Compatible</option>
                        <option value="langserve">LangServe /invoke</option>
                        <option value="gemini-proxy">Built-in Gemini Proxy</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] text-slate-400">
                        Model Identifier
                      </label>
                      <input
                        type="text"
                        value={draft.defaultModel}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, defaultModel: e.target.value }))
                        }
                        placeholder="gpt-4o-mini / qwen2.5-coder:32b"
                        className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100 focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end pb-1.5">
                      <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
                        <input
                          type="checkbox"
                          checked={draft.directBrowserFetch}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              directBrowserFetch: e.target.checked,
                            }))
                          }
                          className="h-3.5 w-3.5 rounded border-slate-700 bg-[#0B0F17]"
                        />
                        <span>Direct browser fetch (for local CORS endpoints like Ollama)</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Per-Agent / Sub-Agent Endpoint Routing Overrides */}
              <div className="border-t border-slate-800 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-200">
                    Per-Agent & Sub-Agent Endpoint Overrides
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Route individual nodes to specialized endpoints
                  </span>
                </div>

                <div className="space-y-2">
                  {AGENT_GROUPS.map((group) => {
                    const ov = draft.overrides[group.key];
                    return (
                      <div
                        key={group.key}
                        className="rounded-md border border-slate-800 bg-[#0B0F17] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="font-medium text-slate-200">{group.label}</div>
                            <div className="text-[10px] text-slate-400">
                              {group.description}
                            </div>
                          </div>
                          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300 whitespace-nowrap shrink-0">
                            <input
                              type="checkbox"
                              checked={ov.enabled}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  overrides: {
                                    ...p.overrides,
                                    [group.key]: {
                                      ...ov,
                                      enabled: e.target.checked,
                                    },
                                  },
                                }))
                              }
                            />
                            <span>Custom Override</span>
                          </label>
                        </div>

                        {ov.enabled && (
                          <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-slate-800/80 pt-2 sm:grid-cols-3">
                            <input
                              type="url"
                              value={ov.endpointUrl}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  overrides: {
                                    ...p.overrides,
                                    [group.key]: {
                                      ...ov,
                                      endpointUrl: e.target.value,
                                    },
                                  },
                                }))
                              }
                              placeholder="https://endpoint.url/v1/chat/completions"
                              className="sm:col-span-2 rounded border border-slate-700 bg-[#111622] px-2.5 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-400 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={ov.model}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  overrides: {
                                    ...p.overrides,
                                    [group.key]: { ...ov, model: e.target.value },
                                  },
                                }))
                              }
                              placeholder="Model ID"
                              className="rounded border border-slate-700 bg-[#111622] px-2.5 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-400 focus:outline-none"
                            />
                            <select
                              value={ov.protocol}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  overrides: {
                                    ...p.overrides,
                                    [group.key]: {
                                      ...ov,
                                      protocol: e.target.value as EndpointProtocol,
                                    },
                                  },
                                }))
                              }
                              className="rounded border border-slate-700 bg-[#111622] px-2 py-1 text-[11px] text-slate-100"
                            >
                              <option value="gemini-proxy">Built-in Gemini Proxy</option>
                              <option value="openai-compatible">OpenAI-Compatible</option>
                              <option value="langserve">LangServe /invoke</option>
                            </select>
                            <label className="sm:col-span-2 flex items-center gap-2 text-[11px] text-slate-400">
                              <input
                                type="checkbox"
                                checked={ov.directBrowserFetch}
                                onChange={(e) =>
                                  setDraft((p) => ({
                                    ...p,
                                    overrides: {
                                      ...p.overrides,
                                      [group.key]: {
                                        ...ov,
                                        directBrowserFetch: e.target.checked,
                                      },
                                    },
                                  }))
                                }
                              />
                              <span>Direct browser fetch (skip server proxy)</span>
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Connectivity Probe Result */}
          {testResult.status !== 'idle' && (
            <div
              className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                testResult.status === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-200'
                  : testResult.status === 'error'
                    ? 'border-rose-500/40 bg-rose-950/20 text-rose-200'
                    : 'border-sky-500/40 bg-sky-950/20 text-sky-200'
              }`}
            >
              {testResult.status === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestEndpoint}
              className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Play className="h-3.5 w-3.5 text-sky-400" />
              <span>Test Endpoint</span>
            </button>
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_AI_ENDPOINT_CONFIG)}
              className="rounded-md px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200"
            >
              Reset Defaults
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-700 bg-transparent px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="rounded-md bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
            >
              Save Endpoint Config
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
