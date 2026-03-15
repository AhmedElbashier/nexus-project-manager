'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { pusherServer } from '@/lib/pusher';
import { withErrorLogging } from '@/lib/logger';

// ─── Auth helper (swap for Clerk's auth() in production) ─────────────────────

async function getDemoUserId(): Promise<string> {
  const user = await db.user.findFirst();
  return user?.id ?? 'unknown';
}

// ─── Types shared with the client ────────────────────────────────────────────

export type FilterParams = {
  assigneeId?: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH';
  columnId?: string;
  search?: string;
};

// ─── Read helpers ─────────────────────────────────────────────────────────────

export const getUsers = withErrorLogging(async () => {
  return db.user.findMany({
    select: { id: true, name: true, email: true },
    orderBy: { name: 'asc' },
  });
}, 'getUsers');

/**
 * Fetch tasks for a board, optionally filtered.
 * Respects soft-deletes (excludes tasks where deletedAt IS NOT NULL).
 */
export const getFilteredTasks = withErrorLogging(
  async (boardId: string, filters: FilterParams = {}) => {
    return db.task.findMany({
      where: {
        column: { boardId },
        deletedAt: null,
        ...(filters.assigneeId ? { assigneeId: filters.assigneeId } : {}),
        ...(filters.priority ? { priority: filters.priority as 'LOW' | 'MEDIUM' | 'HIGH' } : {}),
        ...(filters.columnId ? { columnId: filters.columnId } : {}),
        ...(filters.search
          ? { title: { contains: filters.search, mode: 'insensitive' } }
          : {}),
      },
      include: {
        assignee: { select: { id: true, name: true } },
        activities: {
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        },
        comments: {
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { order: 'asc' },
    });
  },
  'getFilteredTasks',
);

// ─── Mutations ────────────────────────────────────────────────────────────────

/**
 * Move a single task to a new column/position.
 * Uses a Prisma transaction to keep the order consistent.
 */
export const updateTaskOrder = withErrorLogging(
  async (taskId: string, newColumnId: string, newOrder: number, boardId: string) => {
    const [task, activity] = await db.$transaction(async (tx) => {
      const updated = await tx.task.update({
        where: { id: taskId },
        data: { columnId: newColumnId, order: newOrder },
        include: { column: true },
      });

      const userId = await getDemoUserId();
      const act = await tx.taskActivity.create({
        data: { action: `moved this to ${updated.column.name}`, taskId, userId },
        include: { user: { select: { name: true } } },
      });

      return [updated, act];
    });

    await pusherServer.trigger(`board-${boardId}`, 'task-updated', {
      type: 'move',
      taskId,
      newColumnId,
      newOrder,
      activity: {
        id: activity.id,
        action: activity.action,
        createdAt: activity.createdAt,
        user: activity.user,
      },
    });

    revalidatePath('/');
    return task;
  },
  'updateTaskOrder',
);

/**
 * Bulk-reorder all tasks in a column in a single prisma.$transaction.
 * Called after a full column reorder to avoid N+1 sequential updates.
 */
export const batchUpdateTaskOrder = withErrorLogging(
  async (
    updates: { id: string; order: number; columnId: string }[],
    boardId: string,
  ) => {
    await db.$transaction(
      updates.map(({ id, order, columnId }) =>
        db.task.update({ where: { id }, data: { order, columnId } }),
      ),
    );

    await pusherServer.trigger(`board-${boardId}`, 'task-updated', {
      type: 'batch-reorder',
      updates,
    });

    revalidatePath('/');
  },
  'batchUpdateTaskOrder',
);

/**
 * Update editable task fields (description, assignee, priority, title).
 * Each changed field generates its own audit entry and broadcasts via Pusher.
 */
export const updateTaskDetails = withErrorLogging(
  async (
    taskId: string,
    data: {
      description?: string;
      assigneeId?: string | null;
      title?: string;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH';
    },
    boardId: string,
  ) => {
    const userId = await getDemoUserId();

    // Build Prisma update payload
    const updateData: Record<string, unknown> = {};
    if (data.description !== undefined) updateData.description = data.description;
    if (data.assigneeId !== undefined) updateData.assigneeId = data.assigneeId;
    if (data.title !== undefined) updateData.title = data.title;
    if (data.priority !== undefined) updateData.priority = data.priority;

    // Determine activity messages
    const activityMessages: string[] = [];
    if (data.description !== undefined) activityMessages.push('updated the description');
    if (data.priority !== undefined)
      activityMessages.push(`changed priority to ${data.priority}`);
    if (data.assigneeId !== undefined) {
      if (data.assigneeId) {
        const assignee = await db.user.findUnique({
          where: { id: data.assigneeId },
          select: { name: true },
        });
        activityMessages.push(`assigned this to ${assignee?.name ?? 'someone'}`);
      } else {
        activityMessages.push('removed the assignee');
      }
    }

    const [, activities] = await db.$transaction(async (tx) => {
      const updated = await tx.task.update({ where: { id: taskId }, data: updateData });
      const acts = await Promise.all(
        activityMessages.map((action) =>
          tx.taskActivity.create({
            data: { action, taskId, userId },
            include: { user: { select: { name: true } } },
          }),
        ),
      );
      return [updated, acts];
    });

    const latestActivity = activities.at(-1);

    await pusherServer.trigger(`board-${boardId}`, 'task-updated', {
      type: 'details',
      taskId,
      data,
      activity: latestActivity
        ? {
            id: latestActivity.id,
            action: latestActivity.action,
            createdAt: latestActivity.createdAt,
            user: latestActivity.user,
          }
        : undefined,
    });

    revalidatePath('/');
  },
  'updateTaskDetails',
);

/**
 * Add a comment. Broadcasts the new comment via Pusher so other
 * connected TaskSheets update their feeds without a reload.
 */
export const addComment = withErrorLogging(
  async (taskId: string, content: string, boardId: string) => {
    const userId = await getDemoUserId();

    const comment = await db.comment.create({
      data: { content, taskId, userId },
      include: { user: { select: { name: true } } },
    });

    await pusherServer.trigger(`board-${boardId}`, 'task-updated', {
      type: 'comment',
      taskId,
      comment: {
        id: comment.id,
        content: comment.content,
        createdAt: comment.createdAt,
        user: comment.user,
      },
    });

    revalidatePath('/');
    return comment;
  },
  'addComment',
);

/**
 * Soft-delete a task.  The record stays in the database for audit purposes
 * but is excluded from all board queries via `where: { deletedAt: null }`.
 */
export const softDeleteTask = withErrorLogging(
  async (taskId: string, boardId: string) => {
    await db.task.update({
      where: { id: taskId },
      data: { deletedAt: new Date() },
    });

    await pusherServer.trigger(`board-${boardId}`, 'task-updated', {
      type: 'deleted',
      taskId,
    });

    revalidatePath('/');
  },
  'softDeleteTask',
);

/**
 * Soft-delete all tasks in a column and broadcast a column-cleared event.
 */
export const clearColumnTasks = withErrorLogging(
  async (columnId: string, boardId: string) => {
    const tasks = await db.task.findMany({
      where: { columnId, deletedAt: null },
      select: { id: true },
    });

    if (tasks.length === 0) return;

    await db.task.updateMany({
      where: { columnId, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    await pusherServer.trigger(`board-${boardId}`, 'task-updated', {
      type: 'column-cleared',
      columnId,
    });

    revalidatePath('/');
  },
  'clearColumnTasks',
);

/**
 * Rename a column.
 */
export const renameColumn = withErrorLogging(
  async (columnId: string, name: string) => {
    await db.column.update({ where: { id: columnId }, data: { name } });
    revalidatePath('/');
  },
  'renameColumn',
);

/**
 * Create a new task (used by the AI Magic Input and manual creation).
 */
export const createTask = withErrorLogging(
  async (
    data: {
      title: string;
      description?: string;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH';
      columnId: string;
      assigneeId?: string | null;
    },
    boardId: string,
  ) => {
    const userId = await getDemoUserId();

    // Determine next order position
    const lastTask = await db.task.findFirst({
      where: { columnId: data.columnId, deletedAt: null },
      orderBy: { order: 'desc' },
      select: { order: true },
    });

    const [task] = await db.$transaction(async (tx) => {
      const created = await tx.task.create({
        data: {
          title: data.title,
          description: data.description,
          priority: (data.priority ?? 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH',
          columnId: data.columnId,
          assigneeId: data.assigneeId ?? undefined,
          order: (lastTask?.order ?? -1) + 1,
        },
        include: {
          assignee: { select: { id: true, name: true } },
          activities: { include: { user: { select: { name: true } } } },
          comments: { include: { user: { select: { name: true } } } },
        },
      });

      await tx.taskActivity.create({
        data: { action: 'created this task', taskId: created.id, userId },
      });

      return [created];
    });

    await pusherServer.trigger(`board-${boardId}`, 'task-updated', {
      type: 'created',
      task,
    });

    revalidatePath('/');
    return task;
  },
  'createTask',
);
