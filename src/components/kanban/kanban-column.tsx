'use client';

import { useRef, useState, useTransition, useEffect } from 'react';
import { Droppable } from '@hello-pangea/dnd';
import { useVirtualizer } from '@tanstack/react-virtual';
import { TaskCard } from './task-card';
import { cn } from '@/lib/utils';
import { Plus, MoreHorizontal, Trash2, Pencil, X, Check } from 'lucide-react';
import type { BoardTask } from '@/store/board-store';
import { createTask, clearColumnTasks, renameColumn } from '@/actions/task-actions';
import { toast } from 'sonner';

interface KanbanColumnProps {
  column: { id: string; name: string };
  tasks: BoardTask[];
  onTaskClick?: (taskId: string) => void;
  isDragging?: boolean;
  totalTasksCount: number;
  boardId: string;
}

export function KanbanColumn({
  column,
  tasks,
  onTaskClick,
  isDragging = false,
  totalTasksCount,
  boardId,
}: KanbanColumnProps) {
  const sortedTasks = [...tasks].sort((a, b) => a.order - b.order);
  const parentRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // ── Quick Add state ─────────────────────────────────────────────────────────
  const [isAdding, setIsAdding]       = useState(false);
  const [quickTitle, setQuickTitle]   = useState('');
  const [isAddPending, startAddTx]    = useTransition();
  const quickInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isAdding) setTimeout(() => quickInputRef.current?.focus(), 40);
  }, [isAdding]);

  const handleQuickAdd = () => {
    if (!quickTitle.trim()) { setIsAdding(false); return; }
    startAddTx(async () => {
      try {
        await createTask({ title: quickTitle.trim(), columnId: column.id }, boardId);
        setQuickTitle('');
        setIsAdding(false);
        toast.success('Task added');
      } catch {
        toast.error('Failed to add task');
      }
    });
  };

  // ── Column menu state ───────────────────────────────────────────────────────
  const [menuOpen, setMenuOpen]         = useState(false);
  const [isRenaming, setIsRenaming]     = useState(false);
  const [renameValue, setRenameValue]   = useState(column.name);
  const [isRenamePending, startRenameTx] = useTransition();
  const [isClearPending, startClearTx]  = useTransition();
  const renameInputRef = useRef<HTMLInputElement>(null);

  /* Close menu on outside click */
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  useEffect(() => {
    if (isRenaming) setTimeout(() => renameInputRef.current?.focus(), 40);
  }, [isRenaming]);

  const handleRename = () => {
    if (!renameValue.trim() || renameValue.trim() === column.name) {
      setIsRenaming(false);
      return;
    }
    startRenameTx(async () => {
      try {
        await renameColumn(column.id, renameValue.trim());
        setIsRenaming(false);
        setMenuOpen(false);
        toast.success('Column renamed');
      } catch {
        toast.error('Failed to rename column');
      }
    });
  };

  const handleClearTasks = () => {
    setMenuOpen(false);
    startClearTx(async () => {
      try {
        await clearColumnTasks(column.id, boardId);
        toast.success(`Cleared ${tasks.length} task${tasks.length !== 1 ? 's' : ''}`);
      } catch {
        toast.error('Failed to clear tasks');
      }
    });
  };

  // ── Virtualizer ─────────────────────────────────────────────────────────────
  const fillPct = totalTasksCount > 0 ? Math.round((tasks.length / totalTasksCount) * 100) : 0;

  const rowVirtualizer = useVirtualizer({
    count: sortedTasks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 100,
    overscan: 5,
    measureElement:
      typeof window !== 'undefined'
        ? (el) => el.getBoundingClientRect().height
        : undefined,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();

  return (
    <div
      className="flex flex-col flex-shrink-0 w-[85vw] md:w-[284px] snap-start md:snap-align-none rounded-2xl mr-3 md:mr-3.5 overflow-hidden"
      style={{
        background: 'rgba(255,255,255,0.018)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        border: '1px solid rgba(255,255,255,0.06)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
      }}
      data-testid={`column-${column.id}`}
    >
      {/* ── Progress bar ── */}
      <div className="h-[2px] w-full bg-zinc-800/60 flex-shrink-0">
        <div
          className="h-full bg-indigo-500/60 transition-all duration-700 ease-out rounded-full"
          style={{ width: `${fillPct}%` }}
        />
      </div>

      {/* ── Column header ── */}
      <div className="flex items-center justify-between px-3.5 py-2.5 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {isRenaming ? (
            <form
              onSubmit={(e) => { e.preventDefault(); handleRename(); }}
              className="flex items-center gap-1 flex-1"
            >
              <input
                ref={renameInputRef}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setIsRenaming(false)}
                className="flex-1 bg-zinc-800/80 border border-indigo-500/40 rounded px-2 py-0.5 text-[11px] font-semibold tracking-[0.04em] uppercase text-zinc-200 outline-none min-w-0"
              />
              <button
                type="submit"
                disabled={isRenamePending}
                className="p-0.5 text-emerald-400 hover:text-emerald-300 transition-colors flex-shrink-0"
              >
                {isRenamePending
                  ? <span className="w-3 h-3 border border-emerald-400/50 border-t-emerald-400 rounded-full animate-spin inline-block" />
                  : <Check className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => setIsRenaming(false)}
                className="p-0.5 text-zinc-600 hover:text-zinc-400 transition-colors flex-shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </form>
          ) : (
            <>
              <h3 className="font-semibold text-[11px] tracking-[0.05em] uppercase text-zinc-400 truncate select-none">
                {column.name}
              </h3>
              <span className="flex items-center justify-center bg-zinc-800/80 text-zinc-500 text-[10px] rounded-full h-4 min-w-[16px] px-1.5 font-medium tabular-nums">
                {tasks.length}
              </span>
            </>
          )}
        </div>

        {!isRenaming && (
          <div className="flex items-center gap-0.5 flex-shrink-0">
            {/* Quick add */}
            <button
              aria-label="Add task"
              onClick={() => setIsAdding(true)}
              className="p-1 hover:bg-zinc-800/80 hover:text-zinc-200 text-zinc-600 rounded-md transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            {/* Column menu */}
            <div className="relative" ref={menuRef}>
              <button
                aria-label="Column options"
                onClick={() => setMenuOpen((v) => !v)}
                className="p-1 hover:bg-zinc-800/80 hover:text-zinc-200 text-zinc-600 rounded-md transition-colors"
              >
                {(isClearPending) ? (
                  <span className="w-3.5 h-3.5 border border-zinc-500/40 border-t-zinc-400 rounded-full animate-spin inline-block" />
                ) : (
                  <MoreHorizontal className="w-3.5 h-3.5" />
                )}
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 top-full mt-1 z-30 w-44 rounded-xl overflow-hidden py-1"
                  style={{
                    background: 'rgba(18,18,24,0.97)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
                    backdropFilter: 'blur(12px)',
                  }}
                >
                  <button
                    onClick={() => { setIsRenaming(true); setMenuOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] text-zinc-300 hover:bg-zinc-800/60 hover:text-zinc-100 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-zinc-500" />
                    Rename Column
                  </button>
                  <button
                    onClick={handleClearTasks}
                    disabled={tasks.length === 0}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] text-zinc-300 hover:bg-zinc-800/60 hover:text-zinc-100 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-zinc-500" />
                    Clear Tasks ({tasks.length})
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Quick Add form ── */}
      {isAdding && (
        <div className="px-3 pb-2 flex-shrink-0">
          <form
            onSubmit={(e) => { e.preventDefault(); handleQuickAdd(); }}
            className="flex flex-col gap-1.5"
          >
            <input
              ref={quickInputRef}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setIsAdding(false)}
              placeholder="Task title…"
              className="w-full rounded-lg px-3 py-2 text-[12px] text-zinc-200 placeholder:text-zinc-600 outline-none transition-all"
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(99,102,241,0.35)',
              }}
            />
            <div className="flex gap-1.5">
              <button
                type="submit"
                disabled={!quickTitle.trim() || isAddPending}
                className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors disabled:opacity-40 flex items-center justify-center gap-1"
              >
                {isAddPending ? (
                  <span className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin inline-block" />
                ) : 'Add Task'}
              </button>
              <button
                type="button"
                onClick={() => { setIsAdding(false); setQuickTitle(''); }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
                style={{ border: '1px solid rgba(255,255,255,0.07)' }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Droppable task area ── */}
      <Droppable
        droppableId={column.id}
        mode="virtual"
        renderClone={(provided, _snapshot, rubric) => {
          const task = sortedTasks[rubric.source.index];
          return (
            <div
              ref={provided.innerRef}
              {...provided.draggableProps}
              {...provided.dragHandleProps}
              className="px-3"
            >
              <TaskCard task={task} index={rubric.source.index} />
            </div>
          );
        }}
      >
        {(provided, snapshot) => (
          <div
            ref={(el) => {
              (parentRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
              provided.innerRef(el);
            }}
            {...provided.droppableProps}
            className={cn(
              'flex-1 overflow-y-auto scrollbar-thin transition-colors duration-200',
              snapshot.isDraggingOver ? 'bg-indigo-500/[0.04]' : 'bg-transparent',
            )}
            style={{ maxHeight: 'calc(100vh - 200px)' }}
          >
            {isDragging ? (
              <div className="p-3 pt-1">
                {sortedTasks.map((task, index) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    index={index}
                    onClick={onTaskClick}
                    isAnyCardDragging={isDragging}
                  />
                ))}
              </div>
            ) : (
              <div
                style={{
                  height: `${rowVirtualizer.getTotalSize()}px`,
                  position: 'relative',
                  padding: '12px 12px 4px',
                }}
              >
                {virtualItems.map((virtualRow) => {
                  const task = sortedTasks[virtualRow.index];
                  return (
                    <div
                      key={task.id}
                      data-index={virtualRow.index}
                      ref={rowVirtualizer.measureElement}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        transform: `translateY(${virtualRow.start}px)`,
                        padding: '0 12px 0',
                      }}
                    >
                      <TaskCard
                        task={task}
                        index={virtualRow.index}
                        onClick={onTaskClick}
                        isAnyCardDragging={false}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Droppable>
    </div>
  );
}
