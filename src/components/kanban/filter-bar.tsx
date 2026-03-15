'use client';

import { useTransition, useCallback, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SlidersHorizontal, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/lib/use-is-mobile';
import type { BoardUser } from './task-sheet';

interface FilterBarProps {
  users: BoardUser[];
  columns: { id: string; name: string }[];
}

const PRIORITIES = ['HIGH', 'MEDIUM', 'LOW'] as const;

const PRIORITY_LABELS: Record<string, { label: string; dot: string }> = {
  HIGH:   { label: 'High',   dot: 'bg-red-400' },
  MEDIUM: { label: 'Medium', dot: 'bg-amber-400' },
  LOW:    { label: 'Low',    dot: 'bg-emerald-400' },
};

export function FilterBar({ users, columns }: FilterBarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeAssignee = searchParams.get('assignee') ?? '';
  const activePriority = searchParams.get('priority') ?? '';
  const activeColumn   = searchParams.get('column')   ?? '';
  const activeSearch   = searchParams.get('search')   ?? '';

  const updateParam = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) params.set(key, value);
      else params.delete(key);
      startTransition(() => router.push(`?${params.toString()}`, { scroll: false }));
    },
    [router, searchParams],
  );

  const clearAll = () => {
    startTransition(() => router.push('/', { scroll: false }));
    setDrawerOpen(false);
  };

  const hasActiveFilters = activeAssignee || activePriority || activeColumn || activeSearch;
  const activeCount = [activeAssignee, activePriority, activeColumn, activeSearch].filter(Boolean).length;

  /* ── Shared filter controls ─────────────────────────────────────────────── */
  const filterControls = (
    <div className={cn('flex flex-col gap-4', !isMobile && 'flex-row items-center gap-3 flex-wrap')}>
      {/* Search */}
      <div className={isMobile ? 'flex flex-col gap-1' : ''}>
        {isMobile && <label className="text-[10px] uppercase tracking-widest text-zinc-500 font-semibold">Search</label>}
        <input
          type="text"
          placeholder="Search tasks…"
          value={activeSearch}
          onChange={(e) => updateParam('search', e.target.value)}
          className={cn(
            'bg-zinc-900 border border-zinc-800 rounded-lg pl-3 pr-3 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all',
            isMobile ? 'h-10 w-full' : 'h-8 w-44',
          )}
        />
      </div>

      {/* Priority filter */}
      <div className={isMobile ? 'flex flex-col gap-1' : ''}>
        {isMobile && <label className="text-[10px] uppercase tracking-widest text-zinc-500 font-semibold">Priority</label>}
        <div className="flex items-center gap-1.5">
          {PRIORITIES.map((p) => {
            const { label, dot } = PRIORITY_LABELS[p];
            const active = activePriority === p;
            return (
              <button
                key={p}
                onClick={() => updateParam('priority', active ? '' : p)}
                className={cn(
                  'flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium border transition-all',
                  isMobile ? 'h-10 flex-1 justify-center' : 'h-8',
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
      </div>

      {/* Assignee filter */}
      <div className={isMobile ? 'flex flex-col gap-1' : ''}>
        {isMobile && <label className="text-[10px] uppercase tracking-widest text-zinc-500 font-semibold">Assignee</label>}
        <select
          value={activeAssignee}
          onChange={(e) => updateParam('assignee', e.target.value)}
          className={cn(
            'bg-zinc-900 border border-zinc-800 rounded-lg px-2 text-xs text-zinc-300 outline-none focus:border-indigo-500/50 cursor-pointer transition-all hover:border-zinc-700',
            isMobile ? 'h-10 w-full' : 'h-8',
          )}
        >
          <option value="">All assignees</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.name ?? u.email}</option>
          ))}
        </select>
      </div>

      {/* Column filter */}
      <div className={isMobile ? 'flex flex-col gap-1' : ''}>
        {isMobile && <label className="text-[10px] uppercase tracking-widest text-zinc-500 font-semibold">Column</label>}
        <select
          value={activeColumn}
          onChange={(e) => updateParam('column', e.target.value)}
          className={cn(
            'bg-zinc-900 border border-zinc-800 rounded-lg px-2 text-xs text-zinc-300 outline-none focus:border-indigo-500/50 cursor-pointer transition-all hover:border-zinc-700',
            isMobile ? 'h-10 w-full' : 'h-8',
          )}
        >
          <option value="">All columns</option>
          {columns.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {/* Clear all */}
      {hasActiveFilters && (
        <button
          onClick={clearAll}
          className={cn(
            'rounded-lg text-xs text-zinc-500 hover:text-zinc-300 border border-zinc-800 hover:border-zinc-700 bg-zinc-900 transition-all',
            isMobile ? 'h-10 w-full' : 'h-8 px-3',
          )}
        >
          Clear all filters
        </button>
      )}
    </div>
  );

  /* ── Mobile: compact trigger + bottom drawer ────────────────────────────── */
  if (isMobile) {
    return (
      <>
        <button
          onClick={() => setDrawerOpen(true)}
          className={cn(
            'flex items-center gap-2 h-8 px-3 rounded-lg text-xs font-medium border transition-all',
            hasActiveFilters
              ? 'bg-indigo-600/15 border-indigo-500/40 text-indigo-300'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200',
          )}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filters
          {activeCount > 0 && (
            <span className="bg-indigo-500 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
              {activeCount}
            </span>
          )}
        </button>

        {/* Backdrop */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-40"
            style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
            onClick={() => setDrawerOpen(false)}
          />
        )}

        {/* Drawer */}
        <div
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 rounded-t-2xl transition-transform duration-300 ease-out',
            drawerOpen ? 'translate-y-0' : 'translate-y-full',
          )}
          style={{
            background: 'rgba(14,14,18,0.98)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderBottom: 'none',
            boxShadow: '0 -8px 40px rgba(0,0,0,0.6)',
          }}
        >
          {/* Handle */}
          <div className="flex justify-center pt-3 pb-2">
            <div className="w-10 h-1 rounded-full bg-zinc-700" />
          </div>

          <div className="flex items-center justify-between px-5 pb-3">
            <span className="text-[13px] font-semibold text-zinc-100">Filters</span>
            <button
              onClick={() => setDrawerOpen(false)}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/60 transition-all"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            className="px-5 pb-8 overflow-y-auto"
            style={{ maxHeight: '70dvh' }}
            onClick={(e) => e.stopPropagation()}
          >
            {filterControls}
            {isPending && (
              <p className="text-[10px] text-zinc-600 animate-pulse mt-3">Filtering…</p>
            )}
          </div>
        </div>
      </>
    );
  }

  /* ── Desktop: inline row ────────────────────────────────────────────────── */
  return (
    <div className={cn('transition-opacity duration-200', isPending && 'opacity-60')}>
      {filterControls}
      {isPending && (
        <span className="text-[10px] text-zinc-600 animate-pulse ml-2">Filtering…</span>
      )}
    </div>
  );
}
