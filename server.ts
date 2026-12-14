import 'dotenv/config';
import express, { Request, Response } from 'express';
import { createServer } from 'http';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipVersion === 6) {
    if (
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    ) {
      return true;
    }
  }
  return false;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const hasGeminiKey = Boolean(
      process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY.trim() !== '' &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      ok: true,
      geminiConfigured: hasGeminiKey,
      defaultModel: 'gemini-4-hydrogen',
    });
  });

  // Browser code uses same-origin /api/engine URLs. In local development this
  // server forwards them to Laravel Rust, avoiding browser-side localhost URLs
  // and cross-origin setup. The Rust host defaults to Laravel's port 8000.
  app.use('/api/engine', async (req: Request, res: Response) => {
    let rustOrigin: URL;
    try {
      rustOrigin = new URL(process.env.RUST_API_ORIGIN || 'http://127.0.0.1:8000');
      if (!['http:', 'https:'].includes(rustOrigin.protocol) || rustOrigin.username || rustOrigin.password) {
        res.status(500).json({ error: 'RUST_API_ORIGIN must be an HTTP(S) origin without credentials.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'RUST_API_ORIGIN is not a valid URL.' });
      return;
    }

    const upstreamUrl = new URL(req.originalUrl, rustOrigin);
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    try {
      const upstream = await fetch(upstreamUrl, {
        method: req.method,
        headers: hasBody ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
        body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
        // Rig calls can take longer than ordinary local API requests.
        signal: AbortSignal.timeout(120000),
      });
      const contentType = upstream.headers.get('content-type');
      if (contentType) res.setHeader('Content-Type', contentType);
      res.status(upstream.status).send(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      res.status(503).json({
        error: 'Laravel Rust API is unavailable. Start the Rust host on port 8000 or set RUST_API_ORIGIN.',
        code: 'RUST_API_UNAVAILABLE',
      });
    }
  });

  app.post('/api/ai/reason', async (req: Request, res: Response) => {
    const body = req.body as {
      nodeId?: string;
      agentRole?: string;
      model?: string;
      systemInstruction?: string;
      prompt?: string;
      protocol?: 'gemini-proxy' | 'openai-compatible' | 'langserve';
      customEndpointUrl?: string;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const systemInstruction =
      typeof body.systemInstruction === 'string'
        ? body.systemInstruction.trim()
        : 'You are an Enterprise SDLC Governance & Software Architecture AI agent. Provide concise, structured technical reasoning.';
    const agentRole =
      typeof body.agentRole === 'string' ? body.agentRole.slice(0, 120) : 'SDLC Agent';

    if (!prompt || prompt.length > 16000) {
      res.status(400).json({ error: 'Prompt must be between 1 and 16,000 characters.' });
      return;
    }

    const startTime = Date.now();

    // Route 1: Custom External Endpoint Proxy (SSRF-hardened)
    if (
      body.protocol &&
      body.protocol !== 'gemini-proxy' &&
      typeof body.customEndpointUrl === 'string' &&
      body.customEndpointUrl.trim().length > 0
    ) {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(body.customEndpointUrl.trim());
      } catch {
        res.status(400).json({ error: 'Invalid custom endpoint URL format.' });
        return;
      }

      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
        res.status(400).json({ error: 'Custom endpoint URL must use http or https.' });
        return;
      }

      if (isPrivateOrLoopbackHost(parsedUrl.hostname)) {
        res.status(400).json({
          error:
            'Server proxy blocks private, loopback, or metadata IP addresses. Use a public HTTPS endpoint or client-direct local endpoint mode.',
        });
        return;
      }

      try {
        const modelName =
          typeof body.model === 'string' && body.model.trim()
            ? body.model.trim().slice(0, 120)
            : 'gpt-4o-mini';

        const upstreamPayload =
          body.protocol === 'langserve'
            ? {
                input: {
                  agentRole,
                  systemInstruction,
                  prompt,
                },
              }
            : {
                model: modelName,
                messages: [
                  { role: 'system', content: systemInstruction },
                  { role: 'user', content: prompt },
                ],
                temperature: 0.2,
              };

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);

        const upstreamRes = await fetch(parsedUrl.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(upstreamPayload),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        const rawText = await upstreamRes.text();
        if (!upstreamRes.ok) {
          res.status(upstreamRes.status).json({
            error: `Custom endpoint returned HTTP ${upstreamRes.status}: ${rawText.slice(0, 300)}`,
          });
          return;
        }

        let extractedText = rawText;
        let tokens = Math.max(80, Math.round((prompt.length + rawText.length) / 4));
        try {
          const parsedJson = JSON.parse(rawText) as Record<string, unknown>;
          const choices = parsedJson.choices as
            | Array<{ message?: { content?: string }; text?: string }>
            | undefined;
          if (Array.isArray(choices) && choices[0]) {
            extractedText = choices[0].message?.content || choices[0].text || rawText;
          } else if (typeof parsedJson.output === 'string') {
            extractedText = parsedJson.output;
          } else if (
            parsedJson.output &&
            typeof (parsedJson.output as Record<string, unknown>).content === 'string'
          ) {
            extractedText = (parsedJson.output as Record<string, unknown>).content as string;
          } else if (typeof parsedJson.text === 'string') {
            extractedText = parsedJson.text;
          }
          const usage = parsedJson.usage as { total_tokens?: number } | undefined;
          if (usage?.total_tokens) {
            tokens = usage.total_tokens;
          }
        } catch {
          // keep plain text
        }

        res.json({
          text: extractedText,
          model: modelName,
          endpointUsed: parsedUrl.origin + parsedUrl.pathname,
          latencyMs: Date.now() - startTime,
          tokens,
        });
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Custom endpoint request failed';
        res.status(502).json({ error: `Failed to reach custom endpoint: ${message}` });
        return;
      }
    }

    // Route 2: Built-in Server-Side Gemini API (@google/genai)
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Settings > Secrets. Switch to Deterministic Simulation mode or configure GEMINI_API_KEY.',
      });
      return;
    }

    const requestedModel =
      typeof body.model === 'string' && ALLOWED_GEMINI_MODELS.has(body.model.trim())
        ? body.model.trim()
        : 'gemini-4-hydrogen';

    try {
      const response = await ai.models.generateContent({
        model: requestedModel,
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      const text = (response.text ?? '').trim();
      const usageMeta = response.usageMetadata;
      const totalTokens =
        usageMeta?.totalTokenCount ??
        Math.max(90, Math.round((prompt.length + text.length) / 4));

      res.json({
        text: text || 'Completed reasoning step.',
        model: requestedModel,
        endpointUsed: '/api/ai/reason',
        latencyMs: Date.now() - startTime,
        tokens: totalTokens,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini API request failed';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      // Reuse Express's public listener for Vite's HMR websocket. In middleware
      // mode Vite otherwise opens a second listener (24678) that is not an app
      // HTTP endpoint and answers ordinary browser requests with 426 Upgrade Required.
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*path', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LangChain SDLC Simulator server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
