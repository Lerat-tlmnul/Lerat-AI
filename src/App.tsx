import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowDown,
  Menu,
  PanelLeft,
  SquarePen,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import type {
  ChatMessage,
  Conversation,
  ImageAttachment,
  ReasoningLevel,
} from './types/chat';
import {
  loadConversations,
  loadDefaultReasoning,
  loadTheme,
  saveConversations,
  saveDefaultReasoning,
  saveTheme,
} from './utils/storage';
import {
  createConversationDoc,
  deleteConversationWithMessages,
  deleteMessageDoc,
  saveMessageDoc,
  subscribeConversations,
  subscribeMessages,
  updateConversationDoc,
} from './utils/firestoreChat';
import { streamChatCompletion } from './utils/streamChat';
import {
  DesktopReasoningBar,
  MobileReasoningSheet,
} from './components/ReasoningSelector';
import { Sidebar } from './components/Sidebar';
import { MessageItem } from './components/MessageItem';
import { Composer } from './components/Composer';

const STARTER_PROMPTS = [
  {
    title: 'Architecture & Code',
    prompt:
      'Conçois une API TypeScript propre avec gestion des erreurs et typage strict.',
  },
  {
    title: 'Analyse d’image',
    prompt:
      'Explique comment structurer une interface responsive mobile et PC fluide.',
  },
  {
    title: 'Raisonnement complexe',
    prompt:
      'Compare trois approches pour optimiser la latence d’un flux SSE temps réel.',
  },
  {
    title: 'Revue technique',
    prompt:
      'Quelles sont les failles de sécurité les plus fréquentes dans une API serverless ?',
  },
];

function createEmptyLocalConversation(reasoningLevel: ReasoningLevel): Conversation {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title: 'Nouvelle discussion',
    messages: [],
    reasoningLevel,
    createdAt: now,
    updatedAt: now,
  };
}

function buildTitleFromMessage(text: string, hasImages: boolean): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return hasImages ? 'Analyse d’image' : 'Nouvelle discussion';
  return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean;
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadTheme());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Local conversations (used seamlessly when not signed in, e.g. on Vercel preview domains)
  const [localConversations, setLocalConversations] = useState<Conversation[]>(() => {
    const loaded = loadConversations();
    return loaded.length > 0
      ? loaded
      : [createEmptyLocalConversation(loadDefaultReasoning())];
  });
  const [localActiveId, setLocalActiveId] = useState<string>(() => {
    const loaded = loadConversations();
    return loaded[0]?.id ?? '';
  });

  // Cloud conversations & messages when Firebase Auth is active
  const [cloudConversations, setCloudConversations] = useState<Conversation[]>([]);
  const [cloudDraftId, setCloudDraftId] = useState<string>(() => crypto.randomUUID());
  const [cloudActiveId, setCloudActiveId] = useState<string>('');
  const [draftReasoning, setDraftReasoning] = useState<ReasoningLevel>(() =>
    loadDefaultReasoning()
  );
  const [firestoreMessages, setFirestoreMessages] = useState<ChatMessage[]>([]);
  const [streamingConvId, setStreamingConvId] = useState<string | null>(null);
  const [streamingAssistant, setStreamingAssistant] = useState<ChatMessage | null>(null);
  const [optimisticUserMsg, setOptimisticUserMsg] = useState<ChatMessage | null>(null);
  const [sessionImages, setSessionImages] = useState<Record<string, ImageAttachment[]>>({});

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileReasoningOpen, setMobileReasoningOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const autoScrollRef = useRef(true);

  const isCloudMode = Boolean(user);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Persist local conversations when not using cloud mode
  useEffect(() => {
    saveConversations(localConversations);
  }, [localConversations]);

  // Ensure localActiveId always points to a valid local conversation
  useEffect(() => {
    if (!localConversations.some((c) => c.id === localActiveId)) {
      if (localConversations.length > 0) {
        setLocalActiveId(localConversations[0].id);
      } else {
        const fresh = createEmptyLocalConversation(loadDefaultReasoning());
        setLocalConversations([fresh]);
        setLocalActiveId(fresh.id);
      }
    }
  }, [localConversations, localActiveId]);

  // Firebase Auth listener (non-blocking)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCloudConversations([]);
        setFirestoreMessages([]);
        setCloudActiveId('');
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to Firestore conversations when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeConversations(
      user.uid,
      (list) => {
        setCloudConversations(list);
        setCloudActiveId((curr) => {
          if (curr && (curr === cloudDraftId || list.some((c) => c.id === curr))) {
            return curr;
          }
          return list[0]?.id ?? cloudDraftId;
        });
      },
      (err) => {
        console.error('Conversations subscription error:', err);
      }
    );
    return () => unsub();
  }, [authReady, user, cloudDraftId]);

  const currentConvId = isCloudMode ? cloudActiveId || cloudDraftId : localActiveId;

  const persistedCloudConv = useMemo(
    () =>
      isCloudMode
        ? cloudConversations.find((c) => c.id === currentConvId) ?? null
        : null,
    [isCloudMode, cloudConversations, currentConvId]
  );

  const activeLocalConv = useMemo(
    () =>
      localConversations.find((c) => c.id === localActiveId) ?? localConversations[0],
    [localConversations, localActiveId]
  );

  // Subscribe to Firestore messages for active cloud conversation
  useEffect(() => {
    if (!authReady || !user || !persistedCloudConv) {
      setFirestoreMessages([]);
      return;
    }
    const unsub = subscribeMessages(
      user.uid,
      persistedCloudConv.id,
      (msgs) => {
        setFirestoreMessages(msgs);
        setOptimisticUserMsg((prev) =>
          prev && msgs.some((m) => m.id === prev.id) ? null : prev
        );
      },
      (err) => {
        console.error('Messages subscription error:', err);
      }
    );
    return () => unsub();
  }, [authReady, user, persistedCloudConv]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxImage(null);
        setMobileSidebarOpen(false);
        setMobileReasoningOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const conversationsList = isCloudMode ? cloudConversations : localConversations;

  const currentReasoningLevel: ReasoningLevel = isCloudMode
    ? persistedCloudConv?.reasoningLevel ?? draftReasoning
    : activeLocalConv?.reasoningLevel ?? draftReasoning;

  const displayedMessages = useMemo(() => {
    if (!isCloudMode) {
      return activeLocalConv?.messages ?? [];
    }
    const base = firestoreMessages.map((m) =>
      sessionImages[m.id] ? { ...m, images: sessionImages[m.id] } : m
    );
    if (
      optimisticUserMsg &&
      streamingConvId === currentConvId &&
      !base.some((m) => m.id === optimisticUserMsg.id)
    ) {
      base.push(optimisticUserMsg);
    }
    if (
      streamingAssistant &&
      streamingConvId === currentConvId &&
      !base.some((m) => m.id === streamingAssistant.id)
    ) {
      base.push(streamingAssistant);
    }
    return base;
  }, [
    isCloudMode,
    activeLocalConv,
    firestoreMessages,
    sessionImages,
    optimisticUserMsg,
    streamingAssistant,
    streamingConvId,
    currentConvId,
  ]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom < 96;
    autoScrollRef.current = isNearBottom;
    setShowScrollDown(!isNearBottom && displayedMessages.length > 0);
  };

  useEffect(() => {
    if (autoScrollRef.current) {
      scrollToBottom('auto');
    }
  }, [displayedMessages, scrollToBottom]);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connexion annulée.';
      if (msg.includes('unauthorized-domain')) {
        setAuthError(
          `Domaine (${window.location.hostname}) non autorisé dans Firebase Auth. Mode local actif.`
        );
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    abortRef.current?.abort();
    setStreamingConvId(null);
    setStreamingAssistant(null);
    setAuthError(null);
    await signOut(auth);
  };

  const handleSelectReasoning = async (level: ReasoningLevel) => {
    saveDefaultReasoning(level);
    setDraftReasoning(level);
    if (isCloudMode) {
      if (persistedCloudConv) {
        await updateConversationDoc(persistedCloudConv.id, { reasoningLevel: level });
      }
    } else {
      setLocalConversations((prev) =>
        prev.map((c) =>
          c.id === activeLocalConv.id ? { ...c, reasoningLevel: level } : c
        )
      );
    }
  };

  const handleNewChat = () => {
    if (streamingConvId === currentConvId) {
      abortRef.current?.abort();
      setStreamingConvId(null);
      setStreamingAssistant(null);
    }

    if (isCloudMode) {
      if (!persistedCloudConv && displayedMessages.length === 0) return;
      const nextDraft = crypto.randomUUID();
      setCloudDraftId(nextDraft);
      setCloudActiveId(nextDraft);
      setFirestoreMessages([]);
      setOptimisticUserMsg(null);
    } else {
      if (activeLocalConv.messages.length === 0) return;
      const fresh = createEmptyLocalConversation(activeLocalConv.reasoningLevel);
      setLocalConversations((prev) => [fresh, ...prev]);
      setLocalActiveId(fresh.id);
    }

    autoScrollRef.current = true;
    setShowScrollDown(false);
  };

  const handleSelectChat = (id: string) => {
    if (id === currentConvId) return;
    if (streamingConvId) {
      abortRef.current?.abort();
      setStreamingConvId(null);
      setStreamingAssistant(null);
      setOptimisticUserMsg(null);
    }
    if (isCloudMode) {
      setCloudActiveId(id);
    } else {
      setLocalActiveId(id);
    }
    autoScrollRef.current = true;
    setShowScrollDown(false);
  };

  const handleDeleteChat = async (id: string) => {
    if (streamingConvId === id) {
      abortRef.current?.abort();
      setStreamingConvId(null);
      setStreamingAssistant(null);
    }

    if (isCloudMode && user) {
      await deleteConversationWithMessages(user.uid, id);
      if (id === currentConvId) {
        const next = cloudConversations.find((c) => c.id !== id);
        if (next) {
          setCloudActiveId(next.id);
        } else {
          const nextDraft = crypto.randomUUID();
          setCloudDraftId(nextDraft);
          setCloudActiveId(nextDraft);
        }
      }
    } else {
      setLocalConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptyLocalConversation(loadDefaultReasoning());
          setLocalActiveId(fresh.id);
          return [fresh];
        }
        if (id === localActiveId) {
          setLocalActiveId(remaining[0].id);
        }
        return remaining;
      });
    }
  };

  const handleClearAll = async () => {
    abortRef.current?.abort();
    setStreamingConvId(null);
    setStreamingAssistant(null);

    if (isCloudMode && user) {
      for (const conv of cloudConversations) {
        await deleteConversationWithMessages(user.uid, conv.id);
      }
      const nextDraft = crypto.randomUUID();
      setCloudDraftId(nextDraft);
      setCloudActiveId(nextDraft);
      setFirestoreMessages([]);
    } else {
      const fresh = createEmptyLocalConversation(currentReasoningLevel);
      setLocalConversations([fresh]);
      setLocalActiveId(fresh.id);
    }
  };

  const runCloudAssistantStream = async (
    uid: string,
    convId: string,
    historyForApi: ChatMessage[],
    assistantSeed: ChatMessage,
    level: ReasoningLevel
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStreamingConvId(convId);
    setStreamingAssistant(assistantSeed);
    autoScrollRef.current = true;

    const reasoningStartAt = Date.now();
    let reasoningEndedAt: number | null = null;
    let latestAssistant = { ...assistantSeed };

    try {
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);

      await streamChatCompletion(
        historyForApi,
        level,
        idToken,
        {
          onReasoningChunk: (chunk) => {
            latestAssistant = {
              ...latestAssistant,
              reasoning: (latestAssistant.reasoning ?? '') + chunk,
            };
            setStreamingAssistant(latestAssistant);
          },
          onContentChunk: (chunk) => {
            if (reasoningEndedAt === null) {
              reasoningEndedAt = Date.now();
            }
            const duration = reasoningEndedAt - reasoningStartAt;
            latestAssistant = {
              ...latestAssistant,
              content: latestAssistant.content + chunk,
              reasoningDurationMs: latestAssistant.reasoning ? duration : undefined,
            };
            setStreamingAssistant(latestAssistant);
          },
          onDone: async () => {
            if (latestAssistant.content.trim() || latestAssistant.reasoning?.trim()) {
              await saveMessageDoc(uid, convId, latestAssistant);
              await updateConversationDoc(convId, {});
            }
            setStreamingAssistant(null);
            setStreamingConvId((curr) => (curr === convId ? null : curr));
          },
          onError: async (errMsg) => {
            latestAssistant = { ...latestAssistant, error: errMsg };
            await saveMessageDoc(uid, convId, latestAssistant);
            setStreamingAssistant(null);
            setStreamingConvId((curr) => (curr === convId ? null : curr));
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        if (latestAssistant.content.trim() || latestAssistant.reasoning?.trim()) {
          await saveMessageDoc(uid, convId, latestAssistant);
        }
      } else {
        const message =
          err instanceof Error ? err.message : 'Erreur lors de la requête.';
        latestAssistant = { ...latestAssistant, error: message };
        await saveMessageDoc(uid, convId, latestAssistant);
      }
      setStreamingAssistant(null);
      setStreamingConvId((curr) => (curr === convId ? null : curr));
    }
  };

  const runLocalAssistantStream = async (
    convId: string,
    historyForApi: ChatMessage[],
    assistantMsgId: string,
    level: ReasoningLevel
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStreamingConvId(convId);
    autoScrollRef.current = true;

    const reasoningStartAt = Date.now();
    let reasoningEndedAt: number | null = null;

    try {
      await streamChatCompletion(
        historyForApi,
        level,
        null,
        {
          onReasoningChunk: (chunk) => {
            setLocalConversations((prev) =>
              prev.map((c) =>
                c.id !== convId
                  ? c
                  : {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId
                          ? { ...m, reasoning: (m.reasoning ?? '') + chunk }
                          : m
                      ),
                    }
              )
            );
          },
          onContentChunk: (chunk) => {
            if (reasoningEndedAt === null) {
              reasoningEndedAt = Date.now();
            }
            const duration = reasoningEndedAt - reasoningStartAt;
            setLocalConversations((prev) =>
              prev.map((c) =>
                c.id !== convId
                  ? c
                  : {
                      ...c,
                      updatedAt: Date.now(),
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId
                          ? {
                              ...m,
                              content: m.content + chunk,
                              reasoningDurationMs: m.reasoning ? duration : undefined,
                            }
                          : m
                      ),
                    }
              )
            );
          },
          onDone: () => {
            setStreamingConvId((curr) => (curr === convId ? null : curr));
          },
          onError: (errMsg) => {
            setLocalConversations((prev) =>
              prev.map((c) =>
                c.id !== convId
                  ? c
                  : {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, error: errMsg } : m
                      ),
                    }
              )
            );
            setStreamingConvId((curr) => (curr === convId ? null : curr));
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const message =
          err instanceof Error ? err.message : 'Erreur lors de la requête.';
        setLocalConversations((prev) =>
          prev.map((c) =>
            c.id !== convId
              ? c
              : {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, error: message } : m
                  ),
                }
          )
        );
      }
      setStreamingConvId((curr) => (curr === convId ? null : curr));
    }
  };

  const handleSendMessage = async (text: string, images: ImageAttachment[]) => {
    const convId = currentConvId;
    const level = currentReasoningLevel;
    const now = Date.now();

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      images: images.length > 0 ? images : undefined,
      createdAt: now,
    };

    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      reasoning: '',
      reasoningLevel: level,
      createdAt: now + 1,
    };

    if (isCloudMode && user) {
      if (images.length > 0) {
        setSessionImages((prev) => ({ ...prev, [userMsg.id]: images }));
      }
      setOptimisticUserMsg(userMsg);

      if (!persistedCloudConv) {
        const title = buildTitleFromMessage(text, images.length > 0);
        await createConversationDoc(user.uid, convId, title, level);
        setCloudActiveId(convId);
      } else {
        await updateConversationDoc(convId, {});
      }

      await saveMessageDoc(user.uid, convId, userMsg);
      const historyForApi = [...displayedMessages, userMsg];
      await runCloudAssistantStream(user.uid, convId, historyForApi, assistantMsg, level);
    } else {
      const updatedHistory = [...activeLocalConv.messages, userMsg];
      const shouldRename = activeLocalConv.messages.length === 0;

      setLocalConversations((prev) =>
        prev.map((c) =>
          c.id !== convId
            ? c
            : {
                ...c,
                title: shouldRename
                  ? buildTitleFromMessage(text, images.length > 0)
                  : c.title,
                updatedAt: now,
                messages: [...updatedHistory, assistantMsg],
              }
        )
      );

      await runLocalAssistantStream(convId, updatedHistory, assistantMsg.id, level);
    }
  };

  const handleRegenerate = async () => {
    if (streamingConvId) return;
    const msgs = displayedMessages;
    if (msgs.length === 0) return;

    const last = msgs[msgs.length - 1];
    const historyWithoutLast =
      last.role === 'assistant' ? msgs.slice(0, -1) : msgs;
    if (historyWithoutLast.length === 0) return;

    const level = currentReasoningLevel;
    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      reasoning: '',
      reasoningLevel: level,
      createdAt: Date.now(),
    };

    if (isCloudMode && user && persistedCloudConv) {
      if (last.role === 'assistant') {
        await deleteMessageDoc(persistedCloudConv.id, last.id);
      }
      await runCloudAssistantStream(
        user.uid,
        persistedCloudConv.id,
        historyWithoutLast,
        assistantMsg,
        level
      );
    } else {
      setLocalConversations((prev) =>
        prev.map((c) =>
          c.id !== currentConvId
            ? c
            : {
                ...c,
                updatedAt: Date.now(),
                messages: [...historyWithoutLast, assistantMsg],
              }
        )
      );
      await runLocalAssistantStream(
        currentConvId,
        historyWithoutLast,
        assistantMsg.id,
        level
      );
    }
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    if (!isCloudMode) {
      setStreamingConvId(null);
    }
  };

  const isStreaming = streamingConvId === currentConvId;

  return (
    <div className="h-[100dvh] w-full flex overflow-hidden bg-zinc-50 dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100">
      <Sidebar
        conversations={conversationsList}
        activeId={currentConvId}
        onSelect={handleSelectChat}
        onNewChat={handleNewChat}
        onDelete={handleDeleteChat}
        onClearAll={handleClearAll}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        user={
          user
            ? {
                displayName: user.displayName,
                email: user.email,
                photoURL: user.photoURL,
              }
            : null
        }
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        authLoading={authLoading}
        authError={authError}
        desktopOpen={desktopSidebarOpen}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        <header className="h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-4 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/85 dark:bg-[#09090B]/85 backdrop-blur-md z-20">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Ouvrir l'historique"
              className="md:hidden min-h-[44px] min-w-[44px] -ml-1.5 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setDesktopSidebarOpen((o) => !o)}
              aria-label={
                desktopSidebarOpen ? 'Masquer la barre latérale' : 'Afficher la barre latérale'
              }
              className="hidden md:flex min-h-[38px] min-w-[38px] rounded-xl items-center justify-center text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <span className="font-display text-base font-semibold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap shrink-0">
              Lerat 1 Flash
            </span>
          </div>

          <DesktopReasoningBar
            value={currentReasoningLevel}
            onChange={handleSelectReasoning}
            disabled={isStreaming}
          />

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              aria-label="Nouvelle discussion"
              className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-0 md:px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <SquarePen className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Nouveau</span>
            </button>
          </div>
        </header>

        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 sm:px-6"
        >
          {displayedMessages.length === 0 ? (
            <div className="min-h-full max-w-2xl mx-auto flex flex-col items-center justify-center py-10">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="text-center space-y-2.5 mb-8"
              >
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white text-balance">
                  Lerat 1 Flash
                </h1>
                <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                  Raisonnement ajustable sur cinq niveaux et analyse d’images en temps réel.
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => handleSendMessage(item.prompt, [])}
                    className="p-4 rounded-2xl text-left bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors cursor-pointer group"
                  >
                    <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-1">
                      {item.title}
                    </div>
                    <div className="text-sm text-zinc-700 dark:text-zinc-300 leading-snug line-clamp-2">
                      {item.prompt}
                    </div>
                  </button>
                ))}
              </motion.div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-6 sm:py-8 space-y-6">
              {displayedMessages.map((msg, idx) => {
                const isLast = idx === displayedMessages.length - 1;
                return (
                  <MessageItem
                    key={msg.id}
                    message={msg}
                    isStreaming={isStreaming && isLast && msg.role === 'assistant'}
                    isLastAssistant={isLast && msg.role === 'assistant'}
                    onRegenerate={handleRegenerate}
                    onPreviewImage={setLightboxImage}
                  />
                );
              })}
            </div>
          )}
        </main>

        <AnimatePresence>
          {showScrollDown && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.15 }}
              className="absolute bottom-24 left-1/2 -translate-x-1/2 z-10 pointer-events-none"
            >
              <button
                type="button"
                onClick={() => {
                  autoScrollRef.current = true;
                  scrollToBottom('smooth');
                  setShowScrollDown(false);
                }}
                aria-label="Descendre en bas de la discussion"
                className="pointer-events-auto min-h-[40px] min-w-[40px] px-3 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-md flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <Composer
          onSend={handleSendMessage}
          onStop={handleStopStreaming}
          isStreaming={isStreaming}
          reasoningLevel={currentReasoningLevel}
          onOpenMobileReasoning={() => setMobileReasoningOpen(true)}
        />
      </div>

      <MobileReasoningSheet
        open={mobileReasoningOpen}
        value={currentReasoningLevel}
        onChange={handleSelectReasoning}
        onClose={() => setMobileReasoningOpen(false)}
      />

      <AnimatePresence>
        {lightboxImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Fermer l'image"
              className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-zinc-900/80 text-white flex items-center justify-center hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImage}
              alt="Aperçu"
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[88dvh] rounded-2xl object-contain shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
