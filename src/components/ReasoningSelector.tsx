import { motion, AnimatePresence } from 'motion/react';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import {
  REASONING_DESCRIPTIONS,
  REASONING_LEVELS,
  type ReasoningLevel,
} from '../types/chat';

interface DesktopReasoningBarProps {
  value: ReasoningLevel;
  onChange: (level: ReasoningLevel) => void;
  disabled?: boolean;
}

export function DesktopReasoningBar({
  value,
  onChange,
  disabled,
}: DesktopReasoningBarProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Niveau de raisonnement"
      className="hidden md:inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80"
    >
      {REASONING_LEVELS.map((level) => {
        const active = value === level;
        return (
          <button
            key={level}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(level)}
            title={REASONING_DESCRIPTIONS[level]}
            className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50 ${
              active
                ? 'text-zinc-950 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            {active && (
              <motion.span
                layoutId="desktop-reasoning-indicator"
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 rounded-lg bg-white dark:bg-zinc-800 shadow-xs border border-zinc-200/70 dark:border-zinc-700/60"
              />
            )}
            <span className="relative z-10">{level}</span>
          </button>
        );
      })}
    </div>
  );
}

interface MobileReasoningSheetProps {
  open: boolean;
  value: ReasoningLevel;
  onChange: (level: ReasoningLevel) => void;
  onClose: () => void;
}

export function MobileReasoningSheet({
  open,
  value,
  onChange,
  onClose,
}: MobileReasoningSheetProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden flex items-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Choisir le niveau de raisonnement"
            className="relative z-10 w-full rounded-t-3xl bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 px-4 pt-3 pb-safe"
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3" />
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-indigo-500" />
                <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-white">
                  Niveau de raisonnement
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5 pb-3">
              {REASONING_LEVELS.map((level) => {
                const active = value === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => {
                      onChange(level);
                      onClose();
                    }}
                    className={`w-full min-h-[52px] px-4 py-2.5 rounded-2xl flex items-center justify-between text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-500/10 dark:bg-indigo-500/15 border border-indigo-500/40 text-zinc-950 dark:text-white'
                        : 'bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800/70 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold">{level}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {REASONING_DESCRIPTIONS[level]}
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 text-indigo-500 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
