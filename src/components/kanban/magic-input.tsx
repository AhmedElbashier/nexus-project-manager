'use client';

import { useState, useRef, useTransition, useEffect } from 'react';
import { parseNaturalLanguageTask } from '@/actions/ai-actions';
import { createTask } from '@/actions/task-actions';
import { suggestPriority } from '@/actions/ai-actions';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Sparkles, X, Command } from 'lucide-react';

interface MagicInputProps {
  defaultColumnId: string;
  boardId: string;
  users: { id: string; name: string | null; email: string }[];
}

const PRIORITY_COLOR: Record<string, string> = {
  HIGH:   'text-red-400',
  MEDIUM: 'text-amber-400',
  LOW:    'text-emerald-400',
};

export function MagicInput({ defaultColumnId, boardId, users }: MagicInputProps) {
  const [isOpen, setIsOpen]         = useState(false);
  const [input, setInput]           = useState('');
  const [isPending, startTransition] = useTransition();
  const [preview, setPreview]       = useState<Awaited<ReturnType<typeof parseNaturalLanguageTask>> | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /* ── CMD+K global shortcut ────────────────────────────────────────────── */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen((v) => !v);
      }
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  /* Auto-focus textarea when modal opens */
  useEffect(() => {
    if (isOpen) setTimeout(() => textareaRef.current?.focus(), 60);
  }, [isOpen]);

  const handlePreview = async () => {
    if (!input.trim()) return;
    setIsPreviewing(true);
    try {
      const parsed = await parseNaturalLanguageTask(input);
      setPreview(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'AI_RATE_LIMIT') {
        toast.error('Gemini free-tier quota reached. Try again tomorrow or upgrade your API key.');
      } else {
        toast.error('AI parsing failed. Check your GEMINI_API_KEY.');
      }
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleCreate = () => {
    if (!preview) return;
    const assignee = preview.assigneeName
      ? users.find(
          (u) =>
            u.name?.toLowerCase().includes(preview.assigneeName!.toLowerCase()) ||
            u.email.toLowerCase().includes(preview.assigneeName!.toLowerCase()),
        )
      : null;

    startTransition(async () => {
      try {
        await createTask(
          {
            title: preview.title,
            description: preview.description || undefined,
            priority: preview.priority,
            columnId: defaultColumnId,
            assigneeId: assignee?.id ?? null,
          },
          boardId,
        );
        toast.success(`Task created: "${preview.title}"`);
        setInput('');
        setPreview(null);
        setIsOpen(false);
      } catch {
        toast.error('Failed to create task.');
      }
    });
  };

  const handleAutoSuggestPriority = async () => {
    if (!preview) return;
    try {
      const suggestion = await suggestPriority(preview.title, preview.description ?? '');
      setPreview((p) => (p ? { ...p, priority: suggestion.priority } : p));
      toast.info(`Priority → ${suggestion.priority} — ${suggestion.reason}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      toast.error(msg === 'AI_RATE_LIMIT' ? 'Gemini quota reached. Try again later.' : 'Could not suggest priority.');
    }
  };

  const close = () => { setIsOpen(false); setPreview(null); setInput(''); };

  return (
    <>
      {/* ── Trigger button ── */}
      <button
        onClick={() => setIsOpen(true)}
        className={cn(
          'relative flex items-center gap-2 h-8 px-3 overflow-hidden',
          'bg-zinc-900/80 border border-zinc-800/80 rounded-lg',
          'hover:border-indigo-500/30 hover:bg-indigo-500/5',
          'text-zinc-500 hover:text-indigo-300',
          'text-[11px] font-medium tracking-[0.02em]',
          'transition-all duration-200',
          'shimmer-btn',
        )}
      >
        <Sparkles className="w-3 h-3 text-indigo-400 flex-shrink-0" />
        <span>Magic Input</span>
        <span className="ml-1 flex items-center gap-0.5 text-zinc-600 text-[10px]">
          <Command className="w-2.5 h-2.5" />K
        </span>
      </button>

      {/* ── Command-palette modal ── */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)' }}
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          <div
            className="w-full max-w-[540px] rounded-2xl overflow-hidden"
            style={{
              background: 'rgba(14,14,18,0.95)',
              border: '1px solid rgba(99,102,241,0.2)',
              boxShadow:
                '0 0 0 1px rgba(99,102,241,0.08), 0 24px 80px rgba(0,0,0,0.7), 0 0 60px rgba(99,102,241,0.06)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-5 py-3.5"
              style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
            >
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-md bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center">
                  <Sparkles className="w-3 h-3 text-indigo-400" />
                </div>
                <span className="text-[13px] font-semibold text-zinc-100 tracking-[-0.01em]">
                  AI Magic Input
                </span>
                <span className="text-[10px] text-zinc-600 font-medium bg-zinc-800/80 px-1.5 py-0.5 rounded border border-zinc-700/30">
                  Gemini
                </span>
              </div>
              <button
                onClick={close}
                className="p-1 text-zinc-600 hover:text-zinc-300 hover:bg-zinc-800/60 rounded-md transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-4">
              {/* Input */}
              {!preview && (
                <div>
                  <label className="text-[10px] uppercase tracking-[0.08em] text-zinc-600 font-semibold block mb-2">
                    Describe your task
                  </label>
                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handlePreview();
                    }}
                    rows={3}
                    className={cn(
                      'w-full rounded-xl px-4 py-3',
                      'text-[13px] text-zinc-200 placeholder:text-zinc-700',
                      'resize-none outline-none transition-all',
                      'leading-relaxed tracking-[-0.005em]',
                    )}
                    style={{
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                    placeholder="e.g. 'Draft a meeting agenda, assign to Alice, high priority, due Tuesday'"
                  />
                  <p className="text-[10px] text-zinc-700 mt-1.5 flex items-center gap-1">
                    <Command className="w-2.5 h-2.5" />
                    <span>+ Enter to parse instantly</span>
                  </p>
                </div>
              )}

              {/* Parse button */}
              {!preview && (
                <button
                  onClick={handlePreview}
                  disabled={!input.trim() || isPreviewing}
                  className={cn(
                    'w-full py-2.5 rounded-xl text-[13px] font-semibold',
                    'flex items-center justify-center gap-2 transition-all duration-200',
                    'disabled:opacity-35',
                    'bg-indigo-600 hover:bg-indigo-500 text-white',
                    'shadow-[0_0_20px_rgba(99,102,241,0.25)] hover:shadow-[0_0_28px_rgba(99,102,241,0.4)]',
                  )}
                >
                  {isPreviewing ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Parsing with Gemini…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Parse with AI
                    </>
                  )}
                </button>
              )}

              {/* Preview card */}
              {preview && (
                <div
                  className="rounded-xl p-4 flex flex-col gap-3"
                  style={{
                    background: 'rgba(255,255,255,0.025)',
                    border: '1px solid rgba(255,255,255,0.07)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] uppercase tracking-[0.08em] text-zinc-600 font-semibold">
                      AI Preview — review before creating
                    </p>
                    <button
                      onClick={() => setPreview(null)}
                      className="text-[11px] text-zinc-600 hover:text-zinc-300 transition-colors"
                    >
                      ← Edit
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-[12px]">
                    <div className="col-span-2">
                      <p className="text-zinc-600 mb-1 text-[10px] uppercase tracking-[0.06em]">Title</p>
                      <p className="text-zinc-100 font-semibold tracking-[-0.01em] leading-snug">{preview.title}</p>
                    </div>
                    <div>
                      <p className="text-zinc-600 mb-1 text-[10px] uppercase tracking-[0.06em]">Priority</p>
                      <div className="flex items-center gap-2">
                        <span className={cn('font-semibold', PRIORITY_COLOR[preview.priority])}>
                          {preview.priority}
                        </span>
                        <button
                          onClick={handleAutoSuggestPriority}
                          className="text-[10px] text-indigo-400 hover:text-indigo-300 transition-colors flex items-center gap-1"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          Re-suggest
                        </button>
                      </div>
                    </div>
                    {preview.assigneeName && (
                      <div>
                        <p className="text-zinc-600 mb-1 text-[10px] uppercase tracking-[0.06em]">Assignee</p>
                        <p className="text-zinc-300">{preview.assigneeName}</p>
                      </div>
                    )}
                    {preview.dueDateHint && (
                      <div>
                        <p className="text-zinc-600 mb-1 text-[10px] uppercase tracking-[0.06em]">Due</p>
                        <p className="text-zinc-300">{preview.dueDateHint}</p>
                      </div>
                    )}
                    {preview.description && (
                      <div className="col-span-2">
                        <p className="text-zinc-600 mb-1 text-[10px] uppercase tracking-[0.06em]">Description</p>
                        <p className="text-zinc-500 leading-relaxed">{preview.description}</p>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={handleCreate}
                    disabled={isPending}
                    className={cn(
                      'w-full py-2.5 rounded-xl text-[13px] font-semibold',
                      'flex items-center justify-center gap-2 transition-all duration-200',
                      'disabled:opacity-35 mt-1',
                      'bg-emerald-600 hover:bg-emerald-500 text-white',
                      'shadow-[0_0_20px_rgba(16,185,129,0.2)] hover:shadow-[0_0_28px_rgba(16,185,129,0.35)]',
                    )}
                  >
                    {isPending ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Creating…
                      </>
                    ) : (
                      '✓ Create Task'
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
