import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override render() {
    if (this.state.error) {
      let displayMessage = this.state.error.message;
      try {
        const parsed = JSON.parse(displayMessage) as { error?: string; operationType?: string };
        if (parsed?.error) {
          displayMessage = `${parsed.error} (${parsed.operationType ?? 'firestore'})`;
        }
      } catch {
        // Keep raw message
      }

      return (
        <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-zinc-50 dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100">
          <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-500">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h1 className="font-display text-lg font-semibold">
                Une erreur est survenue
              </h1>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 break-words">
              {displayMessage}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="min-h-[44px] px-4 rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 text-sm font-medium inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Réessayer</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
