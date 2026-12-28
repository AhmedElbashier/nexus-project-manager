/**
 * Pure helpers for Kanban drag-and-drop reordering.
 *
 * @hello-pangea/dnd reports destination.index as the target slot among the
 * destination column's items. Assigning that index to the moved task alone
 * (without splicing) leaves duplicate orders and wrong sibling positions —
 * especially for same-column moves.
 */

export type ReorderableTask = {
  id: string;
  columnId: string;
  order: number;
};

/**
 * Move `taskId` into `destColumnId` at `destIndex`, then renumber `order`
 * densely (0..n-1) in the source and destination columns.
 *
 * Returns a new task array; unknown task ids leave the input unchanged.
 */
export function reorderTasks<T extends ReorderableTask>(
  tasks: T[],
  taskId: string,
  destColumnId: string,
  destIndex: number,
): T[] {
  const moving = tasks.find((t) => t.id === taskId);
  if (!moving) return tasks;

  const sourceColumnId = moving.columnId;
  const withoutMoving = tasks.filter((t) => t.id !== taskId);

  const destColumn = withoutMoving
    .filter((t) => t.columnId === destColumnId)
    .sort((a, b) => a.order - b.order);

  const clampedIndex = Math.max(0, Math.min(destIndex, destColumn.length));
  destColumn.splice(clampedIndex, 0, { ...moving, columnId: destColumnId });

  const placement = new Map<string, { columnId: string; order: number }>();
  destColumn.forEach((t, i) => {
    placement.set(t.id, { columnId: destColumnId, order: i });
  });

  if (sourceColumnId !== destColumnId) {
    withoutMoving
      .filter((t) => t.columnId === sourceColumnId)
      .sort((a, b) => a.order - b.order)
      .forEach((t, i) => {
        placement.set(t.id, { columnId: sourceColumnId, order: i });
      });
  }

  return tasks.map((t) => {
    const next = placement.get(t.id);
    if (!next) return t;
    if (t.columnId === next.columnId && t.order === next.order) return t;
    return { ...t, columnId: next.columnId, order: next.order };
  });
}

/** Absolute column/order assignment from a persisted batch-reorder event. */
export type TaskOrderUpdate = {
  id: string;
  order: number;
  columnId: string;
};

/**
 * Apply saved order/column assignments onto the current list without treating
 * `order` as a destination index. Used by Pusher `batch-reorder` so clients
 * land on the same layout the server stored.
 */
export function applyTaskOrderUpdates<T extends ReorderableTask>(
  tasks: T[],
  updates: TaskOrderUpdate[],
): T[] {
  const byId = new Map(updates.map((u) => [u.id, u]));
  return tasks.map((t) => {
    const update = byId.get(t.id);
    if (!update) return t;
    if (t.columnId === update.columnId && t.order === update.order) return t;
    return { ...t, columnId: update.columnId, order: update.order };
  });
}

/**
 * Diff before/after reorder into the payload shape used by batchUpdateTaskOrder.
 */
export function orderUpdatesFromReorder<T extends ReorderableTask>(
  before: T[],
  after: T[],
): TaskOrderUpdate[] {
  const beforeById = new Map(before.map((t) => [t.id, t]));
  const updates: { id: string; order: number; columnId: string }[] = [];

  for (const task of after) {
    const prev = beforeById.get(task.id);
    if (!prev) continue;
    if (prev.order !== task.order || prev.columnId !== task.columnId) {
      updates.push({ id: task.id, order: task.order, columnId: task.columnId });
    }
  }

  return updates;
}
