import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  ImagePlus,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import type { ImageAttachment, ReasoningLevel } from '../types/chat';
import { processImageFile } from '../utils/imageUtils';

interface ComposerProps {
  onSend: (text: string, images: ImageAttachment[]) => void;
  onStop: () => void;
  isStreaming: boolean;
  reasoningLevel: ReasoningLevel;
  onOpenMobileReasoning: () => void;
}

export function Composer({
  onSend,
  onStop,
  isStreaming,
  reasoningLevel,
  onOpenMobileReasoning,
}: ComposerProps) {
  const [text, setText] = useState('');
  const [images, setImages] = useState<ImageAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  };

  const handleFiles = async (files: FileList | File[]) => {
    setUploadError(null);
    const list = Array.from(files).slice(0, 4 - images.length);
    if (list.length === 0) return;

    try {
      const processed = await Promise.all(list.map(processImageFile));
      setImages((prev) => [...prev, ...processed].slice(0, 4));
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Erreur lors du chargement de l’image.'
      );
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      await handleFiles(imageFiles);
    }
  };

  const handleSubmit = () => {
    if (isStreaming) {
      onStop();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed && images.length === 0) return;
    onSend(trimmed, images);
    setText('');
    setImages([]);
    setUploadError(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      // On touch devices, Enter adds a newline unless user taps send; on desktop Enter submits
      if (window.matchMedia('(pointer: fine)').matches) {
        e.preventDefault();
        handleSubmit();
      }
    }
  };

  const canSend = (text.trim().length > 0 || images.length > 0) && !isStreaming;

  return (
    <div className="shrink-0 px-3 sm:px-6 pb-safe pt-2 bg-gradient-to-t from-zinc-50 via-zinc-50/95 to-transparent dark:from-[#09090B] dark:via-[#09090B]/95">
      <div className="max-w-3xl mx-auto">
        {uploadError && (
          <p className="mb-2 px-3 text-xs text-rose-500">{uploadError}</p>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) {
              await handleFiles(e.dataTransfer.files);
            }
          }}
          className={`rounded-2xl bg-white dark:bg-zinc-900/95 border transition-colors shadow-sm ${
            isDragging
              ? 'border-indigo-500 ring-2 ring-indigo-500/20'
              : 'border-zinc-200 dark:border-zinc-800 focus-within:border-zinc-400 dark:focus-within:border-zinc-600'
          }`}
        >
          {images.length > 0 && (
            <div className="flex flex-wrap gap-2 px-3.5 pt-3">
              {images.map((img) => (
                <div key={img.id} className="relative group">
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 object-cover rounded-xl border border-zinc-200 dark:border-zinc-700"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setImages((prev) => prev.filter((item) => item.id !== img.id))
                    }
                    aria-label="Retirer l'image"
                    className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 flex items-center justify-center shadow-sm cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-1.5 p-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={async (e) => {
                if (e.target.files?.length) {
                  await handleFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={images.length >= 4 || isStreaming}
              title="Ajouter une image"
              aria-label="Ajouter une image"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 cursor-pointer shrink-0"
            >
              <ImagePlus className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onOpenMobileReasoning}
              disabled={isStreaming}
              aria-label={`Niveau de raisonnement : ${reasoningLevel}`}
              className="md:hidden min-h-[44px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800/90 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>{reasoningLevel}</span>
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                adjustHeight();
              }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder="Écrire à Lerat 1 Flash..."
              aria-label="Message"
              className="flex-1 min-h-[44px] max-h-[168px] py-2.5 px-2 bg-transparent resize-none text-[15px] leading-snug text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none"
            />

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!isStreaming && !canSend}
              aria-label={isStreaming ? 'Arrêter la génération' : 'Envoyer le message'}
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                isStreaming
                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 hover:opacity-90'
                  : canSend
                    ? 'bg-indigo-600 text-white hover:bg-indigo-500 active:scale-95'
                    : 'bg-zinc-200/80 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-600 cursor-not-allowed'
              }`}
            >
              {isStreaming ? (
                <Square className="w-4 h-4 fill-current" />
              ) : (
                <ArrowUp className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
