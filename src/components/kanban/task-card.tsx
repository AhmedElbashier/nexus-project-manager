'use client';

import { Draggable } from '@hello-pangea/dnd';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface TaskCardProps {
  task: {
    id: string;
    title: string;
    description: string | null;
    priority: 'LOW' | 'MEDIUM' | 'HIGH';
    columnId: string;
    order: number;
    assignee?: { id: string; name: string | null } | null;
  };
  index: number;
  onClick?: (taskId: string) => void;
  /** When true (another card is being dragged), all idle cards scale down slightly. */
  isAnyCardDragging?: boolean;
}

const PRIORITY_LEFT: Record<string, string> = {
  HIGH:   'bg-red-500',
  MEDIUM: 'bg-amber-500',
  LOW:    'bg-emerald-500',
};

const PRIORITY_TEXT: Record<string, string> = {
  HIGH:   'text-red-400',
  MEDIUM: 'text-amber-400',
  LOW:    'text-emerald-400',
};

const PRIORITY_DOT: Record<string, string> = {
  HIGH:   'bg-red-500',
  MEDIUM: 'bg-amber-500',
  LOW:    'bg-emerald-500',
};

function getInitials(name: string | null | undefined) {
  if (!name) return '?';
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
}

export function TaskCard({ task, index, onClick, isAnyCardDragging = false }: TaskCardProps) {
  return (
    <Draggable draggableId={task.id} index={index}>
      {(provided, snapshot) => (
        /* Outer div owns the DnD refs — avoids onDragStart type conflict with motion.div */
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          className="mb-2.5"
          style={{ ...provided.draggableProps.style }}
        >
          <motion.div
            layout
            layoutId={task.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: snapshot.isDragging ? 1.03 : isAnyCardDragging ? 0.98 : 1,
            }}
            exit={{ opacity: 0, scale: 0.94, y: -4 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
          {/* ── Card shell ── */}
          <div
            onClick={() => !snapshot.isDragging && onClick?.(task.id)}
            data-testid={`task-card-${task.id}`}
            className={cn(
              /* base */
              'group relative flex overflow-hidden rounded-xl cursor-pointer',
              'bg-zinc-900/50 border transition-all duration-200',
              /* idle */
              'border-zinc-800/60',
              /* hover */
              'hover:border-zinc-700/60 hover:bg-zinc-900/80',
              'hover:shadow-[0_4px_24px_rgba(0,0,0,0.35)]',
              /* dragging */
              snapshot.isDragging && [
                'border-indigo-500/30 bg-zinc-900/90',
                'shadow-[0_16px_48px_rgba(0,0,0,0.55)]',
                'ring-1 ring-indigo-500/20',
              ],
              /* HIGH priority extra glow */
              task.priority === 'HIGH' && !snapshot.isDragging && 'priority-high-glow',
            )}
          >
            {/* Priority left bar */}
            <div
              className={cn(
                'w-[3px] flex-shrink-0 rounded-l-xl',
                PRIORITY_LEFT[task.priority],
                task.priority === 'HIGH' ? 'opacity-90' : 'opacity-60',
              )}
            />

            {/* Card body */}
            <div className="flex-1 min-w-0 px-3 py-2.5">
              {/* Title */}
              <p className="text-[13px] font-medium leading-snug tracking-[-0.01em] text-zinc-100 group-hover:text-white transition-colors line-clamp-2">
                {task.title}
              </p>

              {/* Description */}
              {task.description && (
                <p className="text-[11px] text-zinc-500 line-clamp-1 mt-1 leading-relaxed tracking-[0.01em]">
                  {task.description}
                </p>
              )}

              {/* Footer row */}
              <div className="flex items-center justify-between mt-2.5 gap-2">
                {/* Priority pill */}
                <div className="flex items-center gap-1.5">
                  <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', PRIORITY_DOT[task.priority])} />
                  <span className={cn('text-[10px] font-semibold uppercase tracking-[0.06em]', PRIORITY_TEXT[task.priority])}>
                    {task.priority}
                  </span>
                </div>

                {/* Assignee avatar */}
                {task.assignee ? (
                  <div
                    title={task.assignee.name ?? 'Assigned'}
                    className="w-5 h-5 rounded-full flex items-center justify-center text-[8px] font-bold text-white flex-shrink-0 ring-1 ring-zinc-700/50"
                    style={{
                      background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                    }}
                  >
                    {getInitials(task.assignee.name)}
                  </div>
                ) : (
                  /* Empty state dot */
                  <div className="w-5 h-5 rounded-full border border-dashed border-zinc-700/50 opacity-0 group-hover:opacity-100 transition-opacity" />
                )}
              </div>
            </div>
          </div>
          </motion.div>
        </div>
      )}
    </Draggable>
  );
}
