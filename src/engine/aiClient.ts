import {
  AgentGroupKey,
  AiEndpointConfig,
  EndpointProtocol,
} from '../types/sdlc';

export const DEFAULT_AI_ENDPOINT_CONFIG: AiEndpointConfig = {
  mode: 'deterministic',
  defaultEndpointUrl: '/api/ai/reason',
  defaultProtocol: 'gemini-proxy',
  defaultModel: 'gemini-4-hydrogen',
  directBrowserFetch: false,
  overrides: {
    triage: {
      enabled: false,
      endpointUrl: '/api/ai/reason',
      protocol: 'gemini-proxy',
      model: 'gemini-3.5-flash-lite',
      directBrowserFetch: false,
    },
    architecture: {
      enabled: false,
      endpointUrl: '/api/ai/reason',
      protocol: 'gemini-proxy',
      model: 'gemini-4-hydrogen',
      directBrowserFetch: false,
    },
    coding: {
      enabled: false,
      endpointUrl: '/api/ai/reason',
      protocol: 'gemini-proxy',
      model: 'gemini-4-hydrogen',
      directBrowserFetch: false,
    },
    release: {
      enabled: false,
      endpointUrl: '/api/ai/reason',
      protocol: 'gemini-proxy',
      model: 'gemini-4-hydrogen',
      directBrowserFetch: false,
    },
  },
};

export interface ResolvedEndpoint {
  endpointUrl: string;
  protocol: EndpointProtocol;
  model: string;
  directBrowserFetch: boolean;
  isOverride: boolean;
}

export function resolveAgentEndpoint(
  config: AiEndpointConfig,
  group: AgentGroupKey
): ResolvedEndpoint {
  const override = config.overrides[group];
  if (override && override.enabled) {
    return {
      endpointUrl: override.endpointUrl || config.defaultEndpointUrl,
      protocol: override.protocol || config.defaultProtocol,
      model: override.model || config.defaultModel,
      directBrowserFetch: override.directBrowserFetch,
      isOverride: true,
    };
  }
  return {
    endpointUrl:
      config.mode === 'gemini_server' ? '/api/ai/reason' : config.defaultEndpointUrl,
    protocol:
      config.mode === 'gemini_server' ? 'gemini-proxy' : config.defaultProtocol,
    model: config.defaultModel,
    directBrowserFetch:
      config.mode === 'gemini_server' ? false : config.directBrowserFetch,
    isOverride: false,
  };
}

export interface AiReasonResult {
  text: string;
  endpointUsed: string;
  model: string;
  latencyMs: number;
  tokens: number;
  error?: string;
}

export async function invokeConfiguredAiEndpoint(params: {
  config: AiEndpointConfig;
  agentGroup: AgentGroupKey;
  agentRole: string;
  nodeId: string;
  systemInstruction: string;
  prompt: string;
}): Promise<AiReasonResult | null> {
  if (params.config.mode === 'deterministic') {
    return null;
  }

  const resolved = resolveAgentEndpoint(params.config, params.agentGroup);
  const start = performance.now();

  // Direct client-side fetch for CORS-enabled local endpoints (e.g. Ollama / LM Studio)
  if (
    params.config.mode === 'custom_endpoint' &&
    resolved.directBrowserFetch &&
    resolved.protocol !== 'gemini-proxy'
  ) {
    try {
      const payload =
        resolved.protocol === 'langserve'
          ? {
              input: {
                agentRole: params.agentRole,
                systemInstruction: params.systemInstruction,
                prompt: params.prompt,
              },
            }
          : {
              model: resolved.model,
              messages: [
                { role: 'system', content: params.systemInstruction },
                { role: 'user', content: params.prompt },
              ],
              temperature: 0.2,
            };

      const res = await fetch(resolved.endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const raw = await res.text();
      if (!res.ok) {
        return {
          text: '',
          endpointUsed: resolved.endpointUrl,
          model: resolved.model,
          latencyMs: Math.round(performance.now() - start),
          tokens: 0,
          error: `HTTP ${res.status}: ${raw.slice(0, 200)}`,
        };
      }

      let extracted = raw;
      let tokens = Math.max(80, Math.round((params.prompt.length + raw.length) / 4));
      try {
        const json = JSON.parse(raw) as Record<string, unknown>;
        const choices = json.choices as
          | Array<{ message?: { content?: string }; text?: string }>
          | undefined;
        if (Array.isArray(choices) && choices[0]) {
          extracted = choices[0].message?.content || choices[0].text || raw;
        } else if (typeof json.output === 'string') {
          extracted = json.output;
        } else if (typeof json.text === 'string') {
          extracted = json.text;
        }
        const usage = json.usage as { total_tokens?: number } | undefined;
        if (usage?.total_tokens) tokens = usage.total_tokens;
      } catch {
        // plain text
      }

      return {
        text: extracted.trim(),
        endpointUsed: resolved.endpointUrl,
        model: resolved.model,
        latencyMs: Math.round(performance.now() - start),
        tokens,
      };
    } catch (err) {
      return {
        text: '',
        endpointUsed: resolved.endpointUrl,
        model: resolved.model,
        latencyMs: Math.round(performance.now() - start),
        tokens: 0,
        error: err instanceof Error ? err.message : 'Direct endpoint request failed',
      };
    }
  }

  // Default server proxy route (/api/ai/reason) handles Gemini & public custom endpoints safely
  try {
    const res = await fetch('/api/ai/reason', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nodeId: params.nodeId,
        agentRole: params.agentRole,
        model: resolved.model,
        systemInstruction: params.systemInstruction,
        prompt: params.prompt,
        protocol: resolved.protocol,
        customEndpointUrl:
          resolved.protocol === 'gemini-proxy' ? undefined : resolved.endpointUrl,
      }),
    });

    const data = (await res.json()) as {
      text?: string;
      model?: string;
      endpointUsed?: string;
      latencyMs?: number;
      tokens?: number;
      error?: string;
    };

    if (!res.ok || data.error) {
      return {
        text: '',
        endpointUsed: resolved.endpointUrl,
        model: resolved.model,
        latencyMs: Math.round(performance.now() - start),
        tokens: 0,
        error: data.error || `Server returned HTTP ${res.status}`,
      };
    }

    return {
      text: data.text || '',
      endpointUsed: data.endpointUsed || resolved.endpointUrl,
      model: data.model || resolved.model,
      latencyMs: data.latencyMs || Math.round(performance.now() - start),
      tokens: data.tokens || 140,
    };
  } catch (err) {
    return {
      text: '',
      endpointUsed: resolved.endpointUrl,
      model: resolved.model,
      latencyMs: Math.round(performance.now() - start),
      tokens: 0,
      error: err instanceof Error ? err.message : 'Failed to call /api/ai/reason',
    };
  }
}
