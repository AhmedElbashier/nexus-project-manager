'use client';

import { useTransition, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import type { BoardUser } from './task-sheet';

interface FilterBarProps {
  users: BoardUser[];
  columns: { id: string; name: string }[];
}

const PRIORITIES = ['HIGH', 'MEDIUM', 'LOW'] as const;

const PRIORITY_LABELS: Record<string, { label: string; dot: string }> = {
  HIGH: { label: 'High', dot: 'bg-red-400' },
  MEDIUM: { label: 'Medium', dot: 'bg-amber-400' },
  LOW: { label: 'Low', dot: 'bg-emerald-400' },
};

export function FilterBar({ users, columns }: FilterBarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const activeAssignee = searchParams.get('assignee') ?? '';
  const activePriority = searchParams.get('priority') ?? '';
  const activeColumn = searchParams.get('column') ?? '';
  const activeSearch = searchParams.get('search') ?? '';

  const updateParam = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      startTransition(() => {
        router.push(`?${params.toString()}`, { scroll: false });
      });
    },
    [router, searchParams],
  );

  const clearAll = () => {
    startTransition(() => {
      router.push('/', { scroll: false });
    });
  };

  const hasActiveFilters = activeAssignee || activePriority || activeColumn || activeSearch;

  return (
    <div
      className={cn(
        'flex items-center gap-3 flex-wrap transition-opacity duration-200',
        isPending && 'opacity-60',
      )}
    >
      {/* Search */}
      <div className="relative">
        <input
          type="text"
          placeholder="Search tasks…"
          value={activeSearch}
          onChange={(e) => updateParam('search', e.target.value)}
          className="h-8 w-44 bg-zinc-900 border border-zinc-800 rounded-lg pl-3 pr-3 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all"
        />
      </div>

      {/* Priority filter */}
      <div className="flex items-center gap-1">
        {PRIORITIES.map((p) => {
          const { label, dot } = PRIORITY_LABELS[p];
          const active = activePriority === p;
          return (
            <button
              key={p}
              onClick={() => updateParam('priority', active ? '' : p)}
              className={cn(
                'flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-all',
                active
                  ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200',
              )}
            >
              <span className={cn('w-1.5 h-1.5 rounded-full', dot)} />
              {label}
            </button>
          );
        })}
      </div>

      {/* Assignee filter */}
      <select
        value={activeAssignee}
        onChange={(e) => updateParam('assignee', e.target.value)}
        className="h-8 bg-zinc-900 border border-zinc-800 rounded-lg px-2 text-xs text-zinc-300 outline-none focus:border-indigo-500/50 cursor-pointer transition-all hover:border-zinc-700"
      >
        <option value="">All assignees</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name ?? u.email}
          </option>
        ))}
      </select>

      {/* Column / Status filter */}
      <select
        value={activeColumn}
        onChange={(e) => updateParam('column', e.target.value)}
        className="h-8 bg-zinc-900 border border-zinc-800 rounded-lg px-2 text-xs text-zinc-300 outline-none focus:border-indigo-500/50 cursor-pointer transition-all hover:border-zinc-700"
      >
        <option value="">All columns</option>
        {columns.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      {/* Clear all */}
      {hasActiveFilters && (
        <button
          onClick={clearAll}
          className="h-8 px-3 rounded-lg text-xs text-zinc-500 hover:text-zinc-300 border border-zinc-800 hover:border-zinc-700 bg-zinc-900 transition-all"
        >
          Clear
        </button>
      )}

      {/* Pending indicator */}
      {isPending && (
        <span className="text-[10px] text-zinc-600 animate-pulse">Filtering…</span>
      )}
    </div>
  );
}
