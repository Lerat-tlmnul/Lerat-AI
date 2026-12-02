import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { ChatMessage, Conversation, ReasoningLevel } from '../types/chat';

export const MAX_TITLE_LENGTH = 120;
export const MAX_CONTENT_LENGTH = 100000;
export const MAX_ERROR_LENGTH = 1000;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

function clampText(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

export function subscribeConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'conversations';
  const q = query(collection(db, path), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Conversation[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: typeof data.title === 'string' ? data.title : 'Nouvelle discussion',
          messages: [],
          reasoningLevel: (data.reasoningLevel as ReasoningLevel) || 'Medium',
          createdAt: toMillis(data.createdAt),
          updatedAt: toMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeMessages(
  uid: string,
  conversationId: string,
  onData: (messages: ChatMessage[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  const q = query(collection(db, path), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ChatMessage[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          role: data.role === 'assistant' ? 'assistant' : 'user',
          content: typeof data.content === 'string' ? data.content : '',
          reasoning: typeof data.reasoning === 'string' ? data.reasoning : undefined,
          reasoningDurationMs:
            typeof data.reasoningDurationMs === 'number'
              ? data.reasoningDurationMs
              : undefined,
          reasoningLevel: data.reasoningLevel as ReasoningLevel | undefined,
          createdAt: toMillis(data.createdAt),
          error: typeof data.error === 'string' ? data.error : undefined,
        };
      });
      items.sort((a, b) => a.createdAt - b.createdAt);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createConversationDoc(
  uid: string,
  conversationId: string,
  title: string,
  reasoningLevel: ReasoningLevel
): Promise<void> {
  const path = `conversations/${conversationId}`;
  const safeTitle = clampText(title.trim() || 'Nouvelle discussion', MAX_TITLE_LENGTH);
  try {
    await setDoc(doc(db, 'conversations', conversationId), {
      ownerId: uid,
      title: safeTitle,
      reasoningLevel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateConversationDoc(
  conversationId: string,
  updates: { title?: string; reasoningLevel?: ReasoningLevel }
): Promise<void> {
  const path = `conversations/${conversationId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.title === 'string') {
    payload.title = clampText(
      updates.title.trim() || 'Nouvelle discussion',
      MAX_TITLE_LENGTH
    );
  }
  if (updates.reasoningLevel) {
    payload.reasoningLevel = updates.reasoningLevel;
  }
  try {
    await updateDoc(doc(db, 'conversations', conversationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveMessageDoc(
  uid: string,
  conversationId: string,
  message: ChatMessage
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${message.id}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    conversationId,
    role: message.role,
    content: clampText(message.content ?? '', MAX_CONTENT_LENGTH),
    createdAt: serverTimestamp(),
  };

  if (message.reasoning && message.reasoning.length > 0) {
    payload.reasoning = clampText(message.reasoning, MAX_CONTENT_LENGTH);
  }
  if (typeof message.reasoningDurationMs === 'number' && message.reasoningDurationMs >= 0) {
    payload.reasoningDurationMs = message.reasoningDurationMs;
  }
  if (message.reasoningLevel) {
    payload.reasoningLevel = message.reasoningLevel;
  }
  if (message.images && message.images.length > 0) {
    payload.hasImages = true;
  }
  if (message.error) {
    payload.error = clampText(message.error, MAX_ERROR_LENGTH);
  }

  try {
    await setDoc(doc(db, 'conversations', conversationId, 'messages', message.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMessageDoc(
  conversationId: string,
  messageId: string
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'conversations', conversationId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteConversationWithMessages(
  uid: string,
  conversationId: string
): Promise<void> {
  const messagesPath = `conversations/${conversationId}/messages`;
  try {
    const snap = await getDocs(
      query(collection(db, messagesPath), where('ownerId', '==', uid))
    );
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of docs.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `conversations/${conversationId}`);
  }
}
