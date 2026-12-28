/**
 * Zustand global store for the Kanban board.
 *
 * All Pusher real-time events write to this store.  Components subscribe via
 * selectors so they only re-render when their slice of state changes.
 */

import { create } from 'zustand';
import {
  applyTaskOrderUpdates,
  type TaskOrderUpdate,
} from '@/lib/reorder-tasks';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ActivityItem {
  id: string;
  action: string;
  createdAt: Date;
  user: { name: string | null };
}

export interface CommentItem {
  id: string;
  content: string;
  createdAt: Date;
  user: { name: string | null };
}

export interface BoardTask {
  id: string;
  title: string;
  description: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  columnId: string;
  order: number;
  assignee: { id: string; name: string | null } | null;
  activities: ActivityItem[];
  comments: CommentItem[];
  deletedAt: Date | null;
}

/** A member currently viewing the board (Pusher Presence data). */
export interface PresenceMember {
  id: string;
  name: string;
  color: string;
}

/** Typing state: who is editing which task right now. */
export interface TypingState {
  [taskId: string]: { userId: string; userName: string } | undefined;
}

interface BoardStore {
  // ── Task state ─────────────────────────────────────────────────────────────
  tasks: BoardTask[];
  setTasks: (tasks: BoardTask[]) => void;

  moveTask: (taskId: string, newColumnId: string, newOrder: number) => void;
  applyTaskOrders: (updates: TaskOrderUpdate[]) => void;
  updateTaskFields: (taskId: string, data: Partial<BoardTask>) => void;
  appendActivity: (taskId: string, activity: ActivityItem) => void;
  prependComment: (taskId: string, comment: CommentItem) => void;

  // ── Presence ───────────────────────────────────────────────────────────────
  presentMembers: PresenceMember[];
  setPresentMembers: (members: PresenceMember[]) => void;
  addPresentMember: (member: PresenceMember) => void;
  removePresentMember: (id: string) => void;

  // ── Typing indicators ──────────────────────────────────────────────────────
  typingState: TypingState;
  setTyping: (taskId: string, userId: string, userName: string) => void;
  clearTyping: (taskId: string) => void;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useBoardStore = create<BoardStore>((set) => ({
  // ── Task state ─────────────────────────────────────────────────────────────

  tasks: [],

  setTasks: (tasks) => set({ tasks }),

  // Assign the saved column/order. Drag operations splice via reorderTasks
  // and write the resulting list with setTasks; this path is for Pusher
  // `move` events that already carry the persisted values.
  moveTask: (taskId, newColumnId, newOrder) =>
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId ? { ...t, columnId: newColumnId, order: newOrder } : t,
      ),
    })),

  applyTaskOrders: (updates) =>
    set((state) => ({
      tasks: applyTaskOrderUpdates(state.tasks, updates),
    })),

  updateTaskFields: (taskId, data) =>
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, ...data } : t)),
    })),

  appendActivity: (taskId, activity) =>
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? { ...t, activities: [activity, ...t.activities] }
          : t,
      ),
    })),

  prependComment: (taskId, comment) =>
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? { ...t, comments: [comment, ...t.comments] }
          : t,
      ),
    })),

  // ── Presence ───────────────────────────────────────────────────────────────

  presentMembers: [],

  setPresentMembers: (members) => set({ presentMembers: members }),

  addPresentMember: (member) =>
    set((state) => ({
      presentMembers: state.presentMembers.some((m) => m.id === member.id)
        ? state.presentMembers
        : [...state.presentMembers, member],
    })),

  removePresentMember: (id) =>
    set((state) => ({
      presentMembers: state.presentMembers.filter((m) => m.id !== id),
    })),

  // ── Typing indicators ──────────────────────────────────────────────────────

  typingState: {},

  setTyping: (taskId, userId, userName) =>
    set((state) => ({
      typingState: { ...state.typingState, [taskId]: { userId, userName } },
    })),

  clearTyping: (taskId) =>
    set((state) => {
      const next = { ...state.typingState };
      delete next[taskId];
      return { typingState: next };
    }),
}));
