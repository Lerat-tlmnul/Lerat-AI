export type ReasoningLevel = 'Low' | 'Medium' | 'High' | 'XHigh' | 'Max';

export const REASONING_LEVELS: ReasoningLevel[] = [
  'Low',
  'Medium',
  'High',
  'XHigh',
  'Max',
];

export const REASONING_DESCRIPTIONS: Record<ReasoningLevel, string> = {
  Low: 'Réponse directe et instantanée',
  Medium: 'Équilibre vitesse et analyse',
  High: 'Raisonnement approfondi multi-étapes',
  XHigh: 'Vérification exhaustive et cas limites',
  Max: 'Profondeur analytique maximale',
};

export interface ImageAttachment {
  id: string;
  name: string;
  dataUrl: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  reasoningDurationMs?: number;
  reasoningLevel?: ReasoningLevel;
  images?: ImageAttachment[];
  createdAt: number;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  reasoningLevel: ReasoningLevel;
  updatedAt: number;
  createdAt: number;
}
