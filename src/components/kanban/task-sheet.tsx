'use client';

import * as React from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { toast } from 'sonner';
import { updateTaskDetails, addComment } from '@/actions/task-actions';
import { summarizeComments, suggestPriority } from '@/actions/ai-actions';
import { useBoardStore } from '@/store/board-store';
import { useIsMobile } from '@/lib/use-is-mobile';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BoardUser {
  id: string;
  name: string | null;
  email: string;
}

export interface DetailedTask {
  id: string;
  title: string;
  description: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  columnId: string;
  assignee: { id: string; name: string | null } | null;
  activities: { id: string; action: string; createdAt: Date; user: { name: string | null } }[];
  comments: { id: string; content: string; createdAt: Date; user: { name: string | null } }[];
}

interface TaskSheetProps {
  task: DetailedTask | null;
  boardId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  users: BoardUser[];
  columnName: string;
  onTyping?: (taskId: string, isTyping: boolean) => void;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const PRIORITY_STYLES: Record<string, string> = {
  HIGH: 'bg-red-500/10 text-red-400 border border-red-500/25',
  MEDIUM: 'bg-amber-500/10 text-amber-400 border border-amber-500/25',
  LOW: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25',
};

function formatRelativeTime(date: Date): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

function initials(name: string | null | undefined): string {
  if (!name) return '?';
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
}

function Avatar({ name, size = 'sm' }: { name: string | null; size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'w-6 h-6 text-[9px]' : 'w-8 h-8 text-xs';
  return (
    <div
      className={cn(
        'rounded-full bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center flex-shrink-0 font-semibold text-indigo-300',
        dim,
      )}
    >
      {initials(name)}
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export function TaskSheet({
  task,
  boardId,
  isOpen,
  onOpenChange,
  users,
  columnName,
  onTyping,
}: TaskSheetProps) {
  const [description, setDescription] = React.useState(task?.description ?? '');
  const [assigneeId, setAssigneeId] = React.useState(task?.assignee?.id ?? '');
  const [priority, setPriority] = React.useState<'LOW' | 'MEDIUM' | 'HIGH'>(
    task?.priority ?? 'MEDIUM',
  );
  const [comment, setComment] = React.useState('');
  const [isSavingDesc, setIsSavingDesc] = React.useState(false);
  const [isSummarizing, setIsSummarizing] = React.useState(false);
  const [summary, setSummary] = React.useState<string[] | null>(null);
  const [isSuggestingPriority, setIsSuggestingPriority] = React.useState(false);

  const [localActivities, setLocalActivities] = React.useState(task?.activities ?? []);
  const [localComments, setLocalComments] = React.useState(task?.comments ?? []);

  // Typing indicator from Zustand store
  const typingState = useBoardStore((s) => s.typingState);
  const whoIsTyping = task ? typingState[task.id] : undefined;

  const typingTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  React.useEffect(() => {
    if (task) {
      setDescription(task.description ?? '');
      setAssigneeId(task.assignee?.id ?? '');
      setPriority(task.priority);
      setLocalActivities(task.activities);
      setLocalComments(task.comments);
      setSummary(null);
    }
  }, [task]);

  if (!task) return null;

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleDescriptionChange = (val: string) => {
    setDescription(val);
    // Emit typing events to other clients
    if (onTyping) {
      onTyping(task.id, true);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => onTyping(task.id, false), 2000);
    }
  };

  const handleSaveDescription = async () => {
    if (onTyping) {
      onTyping(task.id, false);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    }
    if (description === task.description) return;
    setIsSavingDesc(true);
    try {
      await updateTaskDetails(task.id, { description }, boardId);
      toast.success('Description saved');
    } catch {
      toast.error('Failed to save description');
    } finally {
      setIsSavingDesc(false);
    }
  };

  const handleAssigneeChange = async (id: string) => {
    const prev = assigneeId;
    setAssigneeId(id);
    try {
      await updateTaskDetails(task.id, { assigneeId: id || null }, boardId);
      const name = users.find((u) => u.id === id)?.name ?? 'someone';
      if (id) toast.success(`Assigned to ${name}`);
    } catch {
      setAssigneeId(prev);
      toast.error('Failed to update assignee');
    }
  };

  const handlePriorityChange = async (p: 'LOW' | 'MEDIUM' | 'HIGH') => {
    const prev = priority;
    setPriority(p);
    try {
      await updateTaskDetails(task.id, { priority: p }, boardId);
    } catch {
      setPriority(prev);
      toast.error('Failed to update priority');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) return;
    const text = comment;
    setComment('');
    try {
      await addComment(task.id, text, boardId);
    } catch {
      setComment(text);
      toast.error('Failed to post comment');
    }
  };

  const handleSummarize = async () => {
    if (localComments.length === 0) {
      toast.info('No comments to summarize yet.');
      return;
    }
    setIsSummarizing(true);
    setSummary(null);
    try {
      const result = await summarizeComments(
        localComments.map((c) => ({
          user: c.user.name ?? 'Unknown',
          content: c.content,
          createdAt: new Date(c.createdAt).toISOString(),
        })),
      );
      setSummary(result.bullets.filter(Boolean));
    } catch {
      toast.error('AI summarization failed. Check your GEMINI_API_KEY.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleAutoSuggestPriority = async () => {
    setIsSuggestingPriority(true);
    try {
      const result = await suggestPriority(task.title, description);
      await handlePriorityChange(result.priority);
      toast.info(`Priority → ${result.priority}: ${result.reason}`);
    } catch {
      toast.error('AI priority suggestion failed.');
    } finally {
      setIsSuggestingPriority(false);
    }
  };

  // ── Timeline ──────────────────────────────────────────────────────────────

  type TimelineEntry = {
    id: string;
    kind: 'comment' | 'activity';
    user: string;
    text: string;
    date: Date;
  };

  const timeline: TimelineEntry[] = [
    ...localActivities.map((a) => ({
      id: a.id,
      kind: 'activity' as const,
      user: a.user.name ?? 'Unknown',
      text: a.action,
      date: new Date(a.createdAt),
    })),
    ...localComments.map((c) => ({
      id: c.id,
      kind: 'comment' as const,
      user: c.user.name ?? 'Unknown',
      text: c.content,
      date: new Date(c.createdAt),
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  const isMobile = useIsMobile();
  const currentUser = users.find((u) => u.id === assigneeId);
  const priorityStyle = PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.MEDIUM;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className={cn(
          'bg-[#111113] border-zinc-800 text-zinc-100 flex flex-col p-0 gap-0 shadow-2xl',
          isMobile ? 'h-[95dvh] w-full rounded-t-2xl' : 'w-[500px] sm:max-w-none',
        )}
      >
        {/* Mobile drag handle */}
        {isMobile && (
          <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
            <div className="w-10 h-1 rounded-full bg-zinc-700" />
          </div>
        )}

        {/* Header */}
        <SheetHeader className="px-5 pt-4 pb-4 border-b border-zinc-800/70 flex-shrink-0 space-y-0">
          <SheetTitle className="text-zinc-100 text-lg font-semibold leading-snug tracking-tight">
            {task.title}
          </SheetTitle>
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] bg-zinc-800/80 text-zinc-300 px-2.5 py-1 rounded-full border border-zinc-700/40 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 inline-block" />
              {columnName}
            </span>
            <span
              className={cn(
                'text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider',
                priorityStyle,
              )}
            >
              {priority}
            </span>
          </div>
        </SheetHeader>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin">

          {/* Metadata */}
          <div className="px-5 py-4 border-b border-zinc-800/50 grid grid-cols-2 gap-x-6 gap-y-4">
            {/* Assignee */}
            <div>
              <p className="text-[10px] uppercase tracking-widest text-zinc-500 font-semibold mb-1.5">
                Assignee
              </p>
              <div className="flex items-center gap-2">
                <Avatar name={currentUser?.name ?? null} size="sm" />
                <select
                  value={assigneeId}
                  onChange={(e) => handleAssigneeChange(e.target.value)}
                  className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded-md px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/30 transition-all cursor-pointer"
                >
                  <option value="">Unassigned</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name ?? u.email}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Priority + AI suggest */}
            <div>
              <p className="text-[10px] uppercase tracking-widest text-zinc-500 font-semibold mb-1.5">
                Priority
              </p>
              <div className="flex items-center gap-2">
                <select
                  value={priority}
                  onChange={(e) =>
                    handlePriorityChange(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')
                  }
                  className="flex-1 bg-zinc-900 border border-zinc-800 rounded-md px-2 py-1.5 text-xs text-zinc-200 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/30 transition-all cursor-pointer"
                >
                  <option value="HIGH">🔴 High</option>
                  <option value="MEDIUM">🟡 Medium</option>
                  <option value="LOW">🟢 Low</option>
                </select>
                <button
                  onClick={handleAutoSuggestPriority}
                  disabled={isSuggestingPriority}
                  title="AI auto-suggest priority"
                  className="w-7 h-7 rounded-md bg-zinc-800 hover:bg-indigo-500/20 hover:border-indigo-500/40 border border-zinc-700 flex items-center justify-center text-zinc-400 hover:text-indigo-300 transition-all disabled:opacity-40 flex-shrink-0 text-xs"
                >
                  {isSuggestingPriority ? '⟳' : '✦'}
                </button>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="px-5 py-4 border-b border-zinc-800/50">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] uppercase tracking-widest text-zinc-500 font-semibold">
                Description
              </p>
              {/* Typing indicator */}
              {whoIsTyping && (
                <span className="text-[10px] text-indigo-400 italic animate-pulse">
                  {whoIsTyping.userName} is typing…
                </span>
              )}
            </div>
            <textarea
              className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg p-3 text-sm text-zinc-200 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/30 transition-all resize-y min-h-[90px] placeholder:text-zinc-600 font-normal leading-relaxed"
              value={description}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              onBlur={handleSaveDescription}
              placeholder="Add a more detailed description…"
            />
            {isSavingDesc && (
              <p className="text-[10px] text-zinc-600 mt-1.5 italic">Saving…</p>
            )}
          </div>

          {/* Activity & Comments */}
          <div className="px-5 py-4">
            <div className="flex items-center justify-between mb-4">
              <p className="text-[10px] uppercase tracking-widest text-zinc-500 font-semibold">
                Activity
              </p>

              {/* AI Summarize button */}
              <button
                onClick={handleSummarize}
                disabled={isSummarizing || localComments.length === 0}
                className="flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 hover:bg-indigo-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                {isSummarizing ? (
                  <>
                    <span className="animate-spin">⟳</span> Summarizing…
                  </>
                ) : (
                  <>✦ AI Summary</>
                )}
              </button>
            </div>

            {/* AI Summary result */}
            {summary && summary.length > 0 && (
              <div className="mb-4 p-3.5 bg-indigo-500/5 border border-indigo-500/15 rounded-xl">
                <p className="text-[10px] uppercase tracking-widest text-indigo-400 font-semibold mb-2">
                  ✦ AI Summary
                </p>
                <ul className="flex flex-col gap-1.5">
                  {summary.map((bullet, i) => (
                    <li key={i} className="flex gap-2 text-xs text-zinc-300 leading-relaxed">
                      <span className="text-indigo-500 flex-shrink-0 mt-0.5">•</span>
                      {bullet}
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => setSummary(null)}
                  className="text-[10px] text-zinc-600 hover:text-zinc-400 mt-2 transition-colors"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Comment composer */}
            <form onSubmit={handleAddComment} className="mb-6">
              <div className="flex items-center gap-2.5">
                <Avatar name={currentUser?.name ?? null} size="md" />
                <input
                  type="text"
                  className="flex-1 bg-zinc-900/70 border border-zinc-800 rounded-full px-4 py-2 text-sm text-zinc-200 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/30 transition-all placeholder:text-zinc-600"
                  placeholder="Write a comment…"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={!comment.trim()}
                  className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 disabled:cursor-not-allowed text-white text-xs font-semibold px-4 py-2 rounded-full transition-colors flex-shrink-0"
                >
                  Post
                </button>
              </div>
            </form>

            {/* Timeline */}
            {timeline.length === 0 ? (
              <p className="text-zinc-600 text-sm text-center py-6">No activity yet.</p>
            ) : (
              <div className="flex flex-col">
                {timeline.map((item, idx) => (
                  <div key={item.id} className="flex gap-3">
                    {/* Icon & connector */}
                    <div className="flex flex-col items-center flex-shrink-0 w-7">
                      <div
                        className={cn(
                          'w-7 h-7 rounded-full flex items-center justify-center text-xs z-10 flex-shrink-0',
                          item.kind === 'comment'
                            ? 'bg-zinc-800 border border-zinc-700/60 text-zinc-400'
                            : 'bg-indigo-500/10 border border-indigo-500/20 text-indigo-400',
                        )}
                      >
                        {item.kind === 'comment' ? '💬' : '⚡'}
                      </div>
                      {idx < timeline.length - 1 && (
                        <div className="w-px flex-1 bg-zinc-800/70 my-1 min-h-[16px]" />
                      )}
                    </div>

                    {/* Text */}
                    <div className="flex-1 pb-4 min-w-0 pt-0.5">
                      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                        <span className="text-xs font-semibold text-zinc-300">{item.user}</span>
                        <span
                          className={cn(
                            'text-xs',
                            item.kind === 'comment' ? 'text-zinc-200' : 'text-zinc-400',
                          )}
                        >
                          {item.kind === 'activity' ? item.text : `— ${item.text}`}
                        </span>
                      </div>
                      <span className="text-[10px] text-zinc-600 mt-0.5 block">
                        {formatRelativeTime(item.date)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
