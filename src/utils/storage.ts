import type { Conversation, ReasoningLevel } from '../types/chat';

const STORAGE_KEY_CHATS = 'lerat_1_flash_chats_v1';
const STORAGE_KEY_THEME = 'lerat_1_flash_theme_v1';
const STORAGE_KEY_REASONING = 'lerat_1_flash_reasoning_v1';

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CHATS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is Conversation =>
        Boolean(c && typeof c.id === 'string' && Array.isArray(c.messages))
    );
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_CHATS, JSON.stringify(conversations));
  } catch {
    // If quota exceeded due to large image attachments, strip images from older chats and retry
    try {
      const trimmed = conversations.map((conv, idx) =>
        idx === 0
          ? conv
          : {
              ...conv,
              messages: conv.messages.map((m) =>
                m.images?.length ? { ...m, images: undefined } : m
              ),
            }
      );
      localStorage.setItem(STORAGE_KEY_CHATS, JSON.stringify(trimmed));
    } catch {
      // Ignore unrecoverable storage quota errors
    }
  }
}

export function loadTheme(): 'dark' | 'light' {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_THEME);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore
  }
  return 'dark';
}

export function saveTheme(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  } catch {
    // Ignore
  }
}

export function loadDefaultReasoning(): ReasoningLevel {
  try {
    const val = localStorage.getItem(STORAGE_KEY_REASONING);
    if (
      val === 'Low' ||
      val === 'Medium' ||
      val === 'High' ||
      val === 'XHigh' ||
      val === 'Max'
    ) {
      return val;
    }
  } catch {
    // Ignore
  }
  return 'Medium';
}

export function saveDefaultReasoning(level: ReasoningLevel): void {
  try {
    localStorage.setItem(STORAGE_KEY_REASONING, level);
  } catch {
    // Ignore
  }
}
