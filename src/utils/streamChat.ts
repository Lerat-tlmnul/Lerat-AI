import type { ChatMessage, ReasoningLevel } from '../types/chat';

export interface StreamHandlers {
  onReasoningChunk: (chunk: string) => void;
  onContentChunk: (chunk: string) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

type ApiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

function serializeMessages(messages: ChatMessage[]) {
  return messages
    .filter((m) => m.content.trim().length > 0 || (m.images && m.images.length > 0))
    .map((m) => {
      if (m.role === 'user' && m.images && m.images.length > 0) {
        const parts: ApiContentPart[] = [];
        if (m.content.trim()) {
          parts.push({ type: 'text', text: m.content.trim() });
        }
        for (const img of m.images) {
          parts.push({ type: 'image_url', image_url: { url: img.dataUrl } });
        }
        return { role: m.role, content: parts };
      }
      return { role: m.role, content: m.content };
    });
}

export async function streamChatCompletion(
  messages: ChatMessage[],
  reasoningLevel: ReasoningLevel,
  idToken: string | null | undefined,
  handlers: StreamHandlers,
  signal: AbortSignal
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }

  const response = await fetch('/api/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      messages: serializeMessages(messages),
      reasoningLevel,
    }),
    signal,
  });

  if (!response.ok) {
    let errMessage = `Erreur serveur (${response.status})`;
    try {
      const rawText = await response.text();
      if (rawText) {
        try {
          const data = JSON.parse(rawText) as { error?: string };
          if (data?.error) {
            errMessage = data.error;
          } else {
            errMessage = `${errMessage}: ${rawText.slice(0, 180)}`;
          }
        } catch {
          errMessage = `${errMessage}: ${rawText.slice(0, 180)}`;
        }
      }
    } catch {
      // Ignore body read failure
    }
    handlers.onError(errMessage);
    return;
  }

  if (!response.body) {
    handlers.onError('Flux de réponse indisponible.');
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let insideThinkTag = false;
  let completed = false;

  const processContentPiece = (piece: string) => {
    let remaining = piece;
    while (remaining.length > 0) {
      if (!insideThinkTag) {
        const openIdx = remaining.indexOf('<think>');
        if (openIdx === -1) {
          handlers.onContentChunk(remaining);
          break;
        }
        if (openIdx > 0) {
          handlers.onContentChunk(remaining.slice(0, openIdx));
        }
        insideThinkTag = true;
        remaining = remaining.slice(openIdx + 7);
      } else {
        const closeIdx = remaining.indexOf('</think>');
        if (closeIdx === -1) {
          handlers.onReasoningChunk(remaining);
          break;
        }
        if (closeIdx > 0) {
          handlers.onReasoningChunk(remaining.slice(0, closeIdx));
        }
        insideThinkTag = false;
        remaining = remaining.slice(closeIdx + 8);
      }
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr) continue;

        try {
          const event = JSON.parse(jsonStr) as {
            type: 'reasoning' | 'content' | 'done' | 'error';
            text?: string;
            message?: string;
          };

          if (event.type === 'reasoning' && event.text) {
            handlers.onReasoningChunk(event.text);
          } else if (event.type === 'content' && event.text) {
            processContentPiece(event.text);
          } else if (event.type === 'error') {
            handlers.onError(event.message || 'Erreur lors de la génération.');
            completed = true;
          } else if (event.type === 'done') {
            if (!completed) {
              completed = true;
              handlers.onDone();
            }
          }
        } catch {
          // Ignore malformed event line
        }
      }
    }
  } finally {
    if (!completed && !signal.aborted) {
      handlers.onDone();
    }
  }
}
