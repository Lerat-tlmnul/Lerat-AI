import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { IncomingMessage, ServerResponse } from 'http';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import { SECRET_SYSTEM_PROMPT } from './_secretPrompt.js';

const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const MODEL_ID = 'minimaxai/minimax-m3.1-flash';

type ReasoningLevel = 'Low' | 'Medium' | 'High' | 'XHigh' | 'Max';

interface ChatContentPart {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: {
    url: string;
  };
}

interface SanitizedMessage {
  role: 'user' | 'assistant';
  content: string | ChatContentPart[];
}

interface ReasoningConfig {
  effort: 'low' | 'medium' | 'high';
  maxTokens: number;
  temperature: number;
  directive: string;
}

const REASONING_CONFIGS: Record<ReasoningLevel, ReasoningConfig> = {
  Low: {
    effort: 'low',
    maxTokens: 4096,
    temperature: 0.75,
    directive: 'Reasoning level: Low. Respond directly with minimal internal deliberation.',
  },
  Medium: {
    effort: 'medium',
    maxTokens: 8192,
    temperature: 0.85,
    directive: 'Reasoning level: Medium. Balance speed with clear structured verification.',
  },
  High: {
    effort: 'high',
    maxTokens: 12288,
    temperature: 0.9,
    directive: 'Reasoning level: High. Perform thorough multi-step analysis before responding.',
  },
  XHigh: {
    effort: 'high',
    maxTokens: 16384,
    temperature: 0.95,
    directive:
      'Reasoning level: XHigh. Perform exhaustive step-by-step analysis, check edge cases, and validate every technical detail.',
  },
  Max: {
    effort: 'high',
    maxTokens: 16384,
    temperature: 1.0,
    directive:
      'Reasoning level: Max. Dedicate maximum analytical rigor, verify all assumptions, examine corner cases, and deliver complete precision.',
  },
};

function getFirebaseAdminAuth() {
  const projectId = process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is not configured.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

function isValidReasoningLevel(value: unknown): value is ReasoningLevel {
  return (
    typeof value === 'string' &&
    ['Low', 'Medium', 'High', 'XHigh', 'Max'].includes(value)
  );
}

function sanitizeMessages(rawMessages: unknown): SanitizedMessage[] {
  if (!Array.isArray(rawMessages)) return [];
  const clean: SanitizedMessage[] = [];
  for (const item of rawMessages) {
    if (!item || typeof item !== 'object') continue;
    const msg = item as Record<string, unknown>;
    if (msg.role !== 'user' && msg.role !== 'assistant') continue;

    if (typeof msg.content === 'string') {
      const trimmed = msg.content.trim();
      if (trimmed.length > 0) {
        clean.push({ role: msg.role, content: trimmed });
      }
    } else if (Array.isArray(msg.content)) {
      const parts: ChatContentPart[] = [];
      for (const p of msg.content) {
        if (!p || typeof p !== 'object') continue;
        const part = p as Record<string, unknown>;
        if (part.type === 'text' && typeof part.text === 'string' && part.text.trim()) {
          parts.push({ type: 'text', text: part.text });
        } else if (
          part.type === 'image_url' &&
          part.image_url &&
          typeof part.image_url === 'object'
        ) {
          const url = (part.image_url as Record<string, unknown>).url;
          if (
            typeof url === 'string' &&
            (url.startsWith('data:image/') || url.startsWith('https://'))
          ) {
            parts.push({ type: 'image_url', image_url: { url } });
          }
        }
      }
      if (parts.length > 0) {
        clean.push({ role: msg.role, content: parts });
      }
    }
  }
  return clean;
}

function sendJson(res: ServerResponse, status: number, data: Record<string, unknown>) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

async function readBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

export async function handleChatRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  // Verify Firebase ID token (no IAM required for verifyIdToken)
  const authHeader = req.headers.authorization;
  const token =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

  if (!token) {
    sendJson(res, 401, { error: 'Authentification Firebase requise.' });
    return;
  }

  try {
    const adminAuth = getFirebaseAdminAuth();
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      sendJson(res, 403, { error: 'Adresse e-mail non vérifiée.' });
      return;
    }
  } catch {
    sendJson(res, 401, { error: 'Jeton Firebase invalide ou expiré.' });
    return;
  }

  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    sendJson(res, 500, { error: 'Variable serveur NVIDIA_API_KEY manquante.' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readBody(req);
  } catch {
    sendJson(res, 400, { error: 'Corps JSON invalide.' });
    return;
  }

  const messages = sanitizeMessages(body?.messages);
  if (messages.length === 0) {
    sendJson(res, 400, { error: 'Au moins un message est requis.' });
    return;
  }

  const reasoningLevel: ReasoningLevel = isValidReasoningLevel(body?.reasoningLevel)
    ? body.reasoningLevel
    : 'Medium';
  const config = REASONING_CONFIGS[reasoningLevel];

  const systemContent = [SECRET_SYSTEM_PROMPT, config.directive]
    .filter(Boolean)
    .join('\n\n');

  const upstreamMessages = [
    ...(systemContent ? [{ role: 'system', content: systemContent }] : []),
    ...messages,
  ];

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  (res as ServerResponse & { flushHeaders?: () => void }).flushHeaders?.();

  const abortController = new AbortController();
  let clientClosed = false;
  let doneSent = false;

  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const sendEvent = (payload: Record<string, unknown>) => {
    if (clientClosed || res.writableEnded) return;
    if (payload.type === 'done') {
      if (doneSent) return;
      doneSent = true;
    }
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const upstreamRes = await fetch(NVIDIA_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        model: MODEL_ID,
        messages: upstreamMessages,
        max_tokens: config.maxTokens,
        seed: 0,
        stream: true,
        temperature: config.temperature,
        top_p: 0.95,
        reasoning_effort: config.effort,
      }),
      signal: abortController.signal,
    });

    if (!upstreamRes.ok || !upstreamRes.body) {
      const errText = await upstreamRes.text().catch(() => 'Upstream error');
      sendEvent({
        type: 'error',
        message: `Erreur modèle (${upstreamRes.status}): ${errText.slice(0, 240)}`,
      });
      res.end();
      return;
    }

    const reader = upstreamRes.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (clientClosed) break;

      buffer += decoder.decode(value, { stream: true });
      const normalized = buffer.replace(/\}\s*data:\s*/g, '}\ndata: ');
      const lines = normalized.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (dataStr === '[DONE]') {
          sendEvent({ type: 'done' });
          continue;
        }

        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{
              delta?: {
                content?: string;
                reasoning_content?: string;
              };
            }>;
          };
          const delta = parsed.choices?.[0]?.delta;
          if (!delta) continue;
          if (typeof delta.reasoning_content === 'string' && delta.reasoning_content.length > 0) {
            sendEvent({ type: 'reasoning', text: delta.reasoning_content });
          }
          if (typeof delta.content === 'string' && delta.content.length > 0) {
            sendEvent({ type: 'content', text: delta.content });
          }
        } catch {
          // Incomplete fragment handled on next chunk
        }
      }
    }

    if (buffer.trim().startsWith('data:')) {
      const tail = buffer.trim().slice(5).trim();
      if (tail && tail !== '[DONE]') {
        try {
          const parsed = JSON.parse(tail) as {
            choices?: Array<{
              delta?: { content?: string; reasoning_content?: string };
            }>;
          };
          const delta = parsed.choices?.[0]?.delta;
          if (delta?.reasoning_content) {
            sendEvent({ type: 'reasoning', text: delta.reasoning_content });
          }
          if (delta?.content) {
            sendEvent({ type: 'content', text: delta.content });
          }
        } catch {
          // Ignore incomplete tail
        }
      }
    }

    sendEvent({ type: 'done' });
    if (!res.writableEnded) {
      res.end();
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError' || clientClosed) {
      if (!res.writableEnded) res.end();
      return;
    }
    sendEvent({
      type: 'error',
      message: err instanceof Error ? err.message : 'Erreur réseau inattendue.',
    });
    if (!res.writableEnded) {
      res.end();
    }
  }
}
