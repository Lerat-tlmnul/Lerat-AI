import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation } from '../types/chat';

interface SidebarUser {
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface SidebarProps {
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  user: SidebarUser | null;
  onSignIn: () => void;
  onSignOut: () => void;
  authLoading: boolean;
  authError: string | null;
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function formatRelativeDate(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "À l'instant";
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Hier';
  return new Date(ts).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}

function SidebarContent({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
  onClearAll,
  theme,
  onToggleTheme,
  user,
  onSignIn,
  onSignOut,
  authLoading,
  authError,
  onCloseMobile,
  isMobile,
}: Omit<SidebarProps, 'desktopOpen' | 'mobileOpen'> & { isMobile?: boolean }) {
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = query.trim()
    ? conversations.filter((c) =>
        c.title.toLowerCase().includes(query.trim().toLowerCase())
      )
    : conversations;

  const userLabel = user ? user.displayName || user.email || 'Compte' : '';
  const initials = userLabel ? userLabel.slice(0, 1).toUpperCase() : '';

  return (
    <div className="flex flex-col h-full bg-zinc-50 dark:bg-[#0D0D10] border-r border-zinc-200 dark:border-zinc-800/80 select-none">
      <div className="p-3 flex items-center gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            if (isMobile) onCloseMobile();
          }}
          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-medium text-sm flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Nouvelle discussion</span>
        </button>

        {isMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
            aria-label="Fermer le menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher..."
            aria-label="Rechercher une discussion"
            className="w-full h-9 pl-8.5 pr-3 rounded-lg bg-white dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
        {filtered.length === 0 ? (
          <p className="px-3 py-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
            {query ? 'Aucun résultat' : 'Aucune discussion enregistrée'}
          </p>
        ) : (
          filtered.map((conv) => {
            const isActive = conv.id === activeId;
            return (
              <div
                key={conv.id}
                className={`group relative flex items-center rounded-xl transition-colors ${
                  isActive
                    ? 'bg-zinc-200/75 dark:bg-zinc-800/80 text-zinc-950 dark:text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-900/80 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelect(conv.id);
                    if (isMobile) onCloseMobile();
                  }}
                  className="flex-1 min-w-0 min-h-[44px] px-3 py-2 flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 shrink-0 opacity-60" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium truncate">
                      {conv.title || 'Nouvelle discussion'}
                    </div>
                    <div className="text-[11px] text-zinc-400 dark:text-zinc-500 flex items-center gap-1.5 tabular-nums">
                      <span>{conv.reasoningLevel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(conv.updatedAt)}</span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(conv.id);
                  }}
                  aria-label={`Supprimer ${conv.title}`}
                  className="min-h-[44px] min-w-[38px] flex items-center justify-center text-zinc-400 hover:text-rose-500 opacity-80 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="p-3 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-1.5">
        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-500" />
            )}
            <span>{theme === 'dark' ? 'Mode clair' : 'Mode sombre'}</span>
          </span>
        </button>

        {conversations.length > 0 && (
          <div>
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="w-full min-h-[40px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-zinc-500 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Effacer l'historique</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-500 transition-colors cursor-pointer"
                >
                  Confirmer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 min-h-[38px] px-2.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium hover:opacity-80 transition-opacity cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
        )}

        <div className="pt-1.5 mt-1 border-t border-zinc-200/70 dark:border-zinc-800/70">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={userLabel}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0 border border-zinc-200 dark:border-zinc-700"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {userLabel}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                title="Se déconnecter"
                aria-label="Se déconnecter"
                className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={onSignIn}
                disabled={authLoading}
                className="w-full min-h-[40px] px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-900 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>
                  {authLoading ? 'Connexion...' : 'Sync Google (Firebase)'}
                </span>
              </button>
              {authError && (
                <p className="px-2 text-[11px] leading-snug text-amber-600 dark:text-amber-400">
                  {authError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <>
      <aside
        className={`hidden md:block shrink-0 transition-[width] duration-200 ease-out overflow-hidden ${
          props.desktopOpen ? 'w-[268px]' : 'w-0'
        }`}
      >
        <div className="w-[268px] h-full">
          <SidebarContent {...props} />
        </div>
      </aside>

      <AnimatePresence>
        {props.mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={props.onCloseMobile}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[290px] max-w-[85vw] h-full shadow-2xl"
            >
              <SidebarContent {...props} isMobile />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
