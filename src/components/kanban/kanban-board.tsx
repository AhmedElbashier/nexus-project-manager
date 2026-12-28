'use client';

import {
  startTransition,
  useOptimistic,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { DragDropContext, DropResult } from '@hello-pangea/dnd';
import { AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';

import { KanbanColumn } from './kanban-column';
import { TaskSheet, type BoardUser, type DetailedTask } from './task-sheet';
import { MagicInput } from './magic-input';
import { PresenceBar } from './presence-bar';

import { updateTaskOrder, batchUpdateTaskOrder } from '@/actions/task-actions';
import { cn } from '@/lib/utils';
import { pusherClient } from '@/lib/pusher';
import {
  orderUpdatesFromReorder,
  reorderTasks,
} from '@/lib/reorder-tasks';
import { useBoardStore, type BoardTask } from '@/store/board-store';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Column {
  id: string;
  name: string;
}

interface KanbanBoardProps {
  initialColumns: Column[];
  initialTasks: BoardTask[];
  boardId: string;
  users: BoardUser[];
}

// ─── Hydration guard ──────────────────────────────────────────────────────────

function useIsMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function KanbanBoard({
  initialColumns,
  initialTasks,
  boardId,
  users,
}: KanbanBoardProps) {
  const isMounted = useIsMounted();

  // ── Zustand store ──────────────────────────────────────────────────────────
  const {
    tasks,
    setTasks,
    moveTask,
    applyTaskOrders,
    updateTaskFields,
    appendActivity,
    prependComment,
    setPresentMembers,
    addPresentMember,
    removePresentMember,
    setTyping,
    clearTyping,
  } = useBoardStore();

  // Seed the store from server-fetched data on first mount
  useEffect(() => {
    setTasks(initialTasks);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [selectedTask, setSelectedTask] = useState<DetailedTask | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // ── Optimistic reordering (instant visual feedback) ────────────────────────
  const [optimisticTasks, setOptimisticTasks] = useOptimistic(
    tasks,
    (
      state: BoardTask[],
      action: { taskId: string; newColumnId: string; newOrder: number },
    ) =>
      reorderTasks(
        state,
        action.taskId,
        action.newColumnId,
        action.newOrder,
      ),
  );

  // ── Pusher subscriptions ───────────────────────────────────────────────────
  useEffect(() => {
    if (!isMounted) return;

    // --- Standard board channel (public) -----------------------------------
    const boardChannel = pusherClient.subscribe(`board-${boardId}`);

    boardChannel.bind('task-updated', (payload: Record<string, unknown>) => {
      const type = payload.type as string;

      if (type === 'move') {
        const { taskId, newColumnId, newOrder, activity } = payload as {
          taskId: string;
          newColumnId: string;
          newOrder: number;
          activity?: BoardTask['activities'][number];
        };
        moveTask(taskId, newColumnId, newOrder);
        if (activity) appendActivity(taskId, activity);

        setSelectedTask((prev) => {
          if (!prev || prev.id !== taskId) return prev;
          return {
            ...prev,
            columnId: newColumnId,
            activities: activity ? [activity, ...prev.activities] : prev.activities,
          };
        });
      } else if (type === 'details') {
        const { taskId, data, activity } = payload as {
          taskId: string;
          data: Partial<BoardTask>;
          activity?: BoardTask['activities'][number];
        };
        updateTaskFields(taskId, data);
        if (activity) appendActivity(taskId, activity);

        setSelectedTask((prev) => {
          if (!prev || prev.id !== taskId) return prev;
          return {
            ...prev,
            ...data,
            activities: activity ? [activity, ...prev.activities] : prev.activities,
          };
        });
      } else if (type === 'comment') {
        const { taskId, comment } = payload as {
          taskId: string;
          comment: BoardTask['comments'][number];
        };
        prependComment(taskId, comment);
        setSelectedTask((prev) =>
          prev?.id === taskId
            ? { ...prev, comments: [comment, ...prev.comments] }
            : prev,
        );
      } else if (type === 'created') {
        const { task: newTask } = payload as { task: BoardTask };
        setTasks([...tasks, newTask]);
      } else if (type === 'deleted') {
        const { taskId } = payload as { taskId: string };
        setTasks(tasks.filter((t) => t.id !== taskId));
        setSelectedTask((prev) => (prev?.id === taskId ? null : prev));
      } else if (type === 'batch-reorder') {
        const { updates } = payload as {
          updates: { id: string; order: number; columnId: string }[];
        };
        applyTaskOrders(updates);
      } else if (type === 'column-cleared') {
        const { columnId } = payload as { columnId: string };
        setTasks(tasks.filter((t) => t.columnId !== columnId));
        setSelectedTask((prev) => (prev?.columnId === columnId ? null : prev));
      }
    });

    // --- Presence channel (tracks who is online) ----------------------------
    const presenceChannel = pusherClient.subscribe(`presence-board-${boardId}`);

    presenceChannel.bind('pusher:subscription_succeeded', (members: {
      each: (cb: (m: { id: string; info: { name: string; color: string } }) => void) => void;
    }) => {
      const list: { id: string; name: string; color: string }[] = [];
      members.each((m) => list.push({ id: m.id, name: m.info.name, color: m.info.color }));
      setPresentMembers(list);
    });

    presenceChannel.bind('pusher:member_added', (member: {
      id: string;
      info: { name: string; color: string };
    }) => {
      addPresentMember({ id: member.id, name: member.info.name, color: member.info.color });
      toast.info(`${member.info.name} joined the board`);
    });

    presenceChannel.bind('pusher:member_removed', (member: { id: string; info: { name: string } }) => {
      removePresentMember(member.id);
    });

    // --- Typing indicators (client events on presence channel) ---------------
    presenceChannel.bind('client-typing-start', (data: { taskId: string; userId: string; userName: string }) => {
      setTyping(data.taskId, data.userId, data.userName);
    });

    presenceChannel.bind('client-typing-stop', (data: { taskId: string }) => {
      clearTyping(data.taskId);
    });

    return () => {
      boardChannel.unbind_all();
      pusherClient.unsubscribe(`board-${boardId}`);
      presenceChannel.unbind_all();
      pusherClient.unsubscribe(`presence-board-${boardId}`);
    };
  }, [boardId, isMounted]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleTaskClick = useCallback(
    (taskId: string) => {
      const task = optimisticTasks.find((t) => t.id === taskId);
      if (task) setSelectedTask(task as DetailedTask);
    },
    [optimisticTasks],
  );

  const onDragStart = () => setIsDragging(true);

  const onDragEnd = async (result: DropResult) => {
    setIsDragging(false);
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    )
      return;

    const newColumnId = destination.droppableId;
    const newOrder = destination.index;

    // Compute the post-drop layout up front. Same-column drops previously
    // batched from the pre-drag `optimisticTasks` list, which wrote the old
    // order back to the server.
    const nextTasks = reorderTasks(
      optimisticTasks,
      draggableId,
      newColumnId,
      newOrder,
    );
    const moved = nextTasks.find((t) => t.id === draggableId);
    if (!moved) return;

    // 1. Optimistic update (instant)
    startTransition(() => {
      setOptimisticTasks({ taskId: draggableId, newColumnId, newOrder });
      setTasks(nextTasks);
    });

    // 2. Persist every task whose order or column changed so siblings stay
    //    dense. Cross-column still records the move activity first.
    const updates = orderUpdatesFromReorder(optimisticTasks, nextTasks);
    if (source.droppableId !== newColumnId) {
      await updateTaskOrder(draggableId, newColumnId, moved.order, boardId);
    }
    const siblingUpdates =
      source.droppableId === newColumnId
        ? updates
        : updates.filter((u) => u.id !== draggableId);
    if (siblingUpdates.length > 0) {
      await batchUpdateTaskOrder(siblingUpdates, boardId);
    }
  };

  const sendTypingEvent = useCallback(
    (taskId: string, isTyping: boolean) => {
      try {
        const channel = pusherClient.channel(`presence-board-${boardId}`);
        if (!channel) return;
        if (isTyping) {
          channel.trigger('client-typing-start', { taskId, userId: 'me', userName: 'You' });
        } else {
          channel.trigger('client-typing-stop', { taskId });
        }
      } catch {
        // Client events silently fail if the channel isn't subscribed yet
      }
    },
    [boardId],
  );

  if (!isMounted) return null;

  const selectedColumnName =
    initialColumns.find((c) => c.id === selectedTask?.columnId)?.name ?? '';

  const totalActiveTasks = optimisticTasks.filter((t) => !t.deletedAt).length;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      {/* Toolbar: presence left · magic input right */}
      <div
        className="flex items-center justify-between px-6 py-2"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}
      >
        <PresenceBar />
        <MagicInput
          defaultColumnId={initialColumns[0]?.id ?? ''}
          boardId={boardId}
          users={users}
        />
      </div>

      <DragDropContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div
          className={cn(
            'flex w-full h-full overflow-x-auto overflow-y-hidden pb-4 pt-4 px-3 md:px-6 scrollbar-thin',
            /* Snap scroll on mobile, disabled during drag */
            !isDragging && 'snap-x snap-mandatory md:snap-none',
          )}
        >
          <AnimatePresence mode="popLayout">
            <div className="flex h-full">
              {initialColumns.map((col) => {
                const columnTasks = optimisticTasks.filter(
                  (t) => t.columnId === col.id && !t.deletedAt,
                );
                return (
                  <KanbanColumn
                    key={col.id}
                    column={col}
                    tasks={columnTasks}
                    onTaskClick={handleTaskClick}
                    isDragging={isDragging}
                    totalTasksCount={totalActiveTasks}
                    boardId={boardId}
                  />
                );
              })}
            </div>
          </AnimatePresence>
        </div>
      </DragDropContext>

      <TaskSheet
        task={selectedTask}
        boardId={boardId}
        isOpen={!!selectedTask}
        onOpenChange={(open) => !open && setSelectedTask(null)}
        users={users}
        columnName={selectedColumnName}
        onTyping={sendTypingEvent}
      />
    </>
  );
}
