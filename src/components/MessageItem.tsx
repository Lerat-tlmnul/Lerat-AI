import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  Brain,
  Check,
  ChevronDown,
  Copy,
  RotateCcw,
} from 'lucide-react';
import type { ChatMessage } from '../types/chat';
import { MarkdownRenderer } from './MarkdownRenderer';

interface MessageItemProps {
  message: ChatMessage;
  isStreaming: boolean;
  isLastAssistant: boolean;
  onRegenerate?: () => void;
  onPreviewImage: (url: string) => void;
}

export function MessageItem({
  message,
  isStreaming,
  isLastAssistant,
  onRegenerate,
  onPreviewImage,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [reasoningOpen, setReasoningOpen] = useState(false);

  const isUser = message.role === 'user';
  const hasReasoning = Boolean(message.reasoning && message.reasoning.trim().length > 0);
  const showReasoningPanel = hasReasoning || (isStreaming && !message.content);

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  if (isUser) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="flex justify-end"
      >
        <div className="max-w-[86%] sm:max-w-[75%] space-y-2">
          {message.images && message.images.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {message.images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => onPreviewImage(img.dataUrl)}
                  className="block rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name || 'Image jointe'}
                    referrerPolicy="no-referrer"
                    className="max-h-56 max-w-[240px] object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {message.content.trim() && (
            <div className="px-4 py-2.5 rounded-2xl rounded-br-md bg-zinc-900 text-zinc-50 dark:bg-zinc-800 dark:text-zinc-100 text-[15px] leading-relaxed whitespace-pre-wrap break-words">
              {message.content}
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="group space-y-2.5"
    >
      <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <span className="font-display font-semibold text-zinc-900 dark:text-zinc-100">
          Lerat 1 Flash
        </span>
        {message.reasoningLevel && (
          <>
            <span aria-hidden="true">·</span>
            <span>{message.reasoningLevel}</span>
          </>
        )}
      </div>

      {showReasoningPanel && (
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/60 dark:bg-zinc-900/50 overflow-hidden">
          <button
            type="button"
            onClick={() => setReasoningOpen((prev) => !prev)}
            aria-expanded={reasoningOpen}
            className="w-full min-h-[40px] px-3.5 py-2 flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Brain className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>
                {isStreaming && !message.content
                  ? 'Raisonnement en cours...'
                  : 'Raisonnement'}
              </span>
              {message.reasoningDurationMs != null && !isStreaming && (
                <span className="text-zinc-400 dark:text-zinc-500 font-mono tabular-nums">
                  {(message.reasoningDurationMs / 1000).toFixed(1)}s
                </span>
              )}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 transition-transform duration-150 ${
                reasoningOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {(reasoningOpen || (isStreaming && !message.content && hasReasoning)) && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="px-3.5 pb-3 pt-1 border-t border-zinc-200/60 dark:border-zinc-800/60 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap max-h-72 overflow-y-auto"
              >
                {message.reasoning || 'Analyse initiale...'}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {message.error ? (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-600 dark:text-rose-400">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{message.error}</span>
        </div>
      ) : message.content ? (
        <div className="min-w-0">
          <MarkdownRenderer content={message.content} />
          {isStreaming && (
            <span
              aria-hidden="true"
              className="inline-block w-1.5 h-4 ml-1 align-middle bg-indigo-500 rounded-xs animate-pulse"
            />
          )}
        </div>
      ) : isStreaming && !hasReasoning ? (
        <div className="flex items-center gap-1.5 py-2">
          <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 animate-bounce [animation-delay:-0.2s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 animate-bounce [animation-delay:-0.1s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 animate-bounce" />
        </div>
      ) : null}

      {!isStreaming && message.content && (
        <div className="flex items-center gap-1 pt-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={handleCopyMessage}
            className="min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Copié</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copier</span>
              </>
            )}
          </button>

          {isLastAssistant && onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="min-h-[36px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Régénérer</span>
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}
