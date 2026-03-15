import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Star, ChevronRight } from 'lucide-react';
import { db } from '@/lib/db';
import { KanbanBoard } from '@/components/kanban/kanban-board';
import { FilterBar } from '@/components/kanban/filter-bar';
import { ShareButton } from '@/components/kanban/share-button';
import type { FilterParams } from '@/actions/task-actions';

// ─── Dynamic metadata ─────────────────────────────────────────────────────────

export async function generateMetadata(): Promise<Metadata> {
  const board = await db.board.findFirst({
    include: { project: { include: { workspace: true } } },
  });

  if (!board) return { title: 'Nexus' };

  return {
    title: `${board.name} — ${board.project.workspace.name}`,
    description: `Kanban board for ${board.project.name}. Track, prioritise, and ship tasks in real time.`,
    openGraph: {
      title: `${board.name} | Nexus`,
      description: board.project.description ?? `Kanban board for ${board.project.name}`,
      type: 'website',
    },
  };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

interface PageProps {
  searchParams: Promise<{
    assignee?: string;
    priority?: string;
    column?: string;
    search?: string;
  }>;
}

export default async function KanbanPage({ searchParams }: PageProps) {
  const params = await searchParams;

  const filters: FilterParams = {
    assigneeId: params.assignee || undefined,
    priority: (params.priority as FilterParams['priority']) || undefined,
    columnId: params.column || undefined,
    search: params.search || undefined,
  };

  // ── Parallel data fetching ─────────────────────────────────────────────────
  const [board, users] = await Promise.all([
    db.board.findFirst({
      include: {
        columns: { orderBy: { order: 'asc' } },
        project: { include: { workspace: true } },
      },
    }),
    db.user.findMany({
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  if (!board) {
    return (
      <div className="min-h-screen bg-[#0E0E11] flex items-center justify-center">
        <div className="text-center">
          <p className="text-zinc-400 text-sm">No board found.</p>
          <p className="text-zinc-600 text-xs mt-1">
            Run{' '}
            <code className="text-indigo-400 font-mono">npx prisma db seed</code> to create
            sample data.
          </p>
        </div>
      </div>
    );
  }

  // Fetch tasks with optional filters (soft-delete aware)
  const tasks = await db.task.findMany({
    where: {
      column: { boardId: board.id },
      deletedAt: null,
      ...(filters.assigneeId ? { assigneeId: filters.assigneeId } : {}),
      ...(filters.priority ? { priority: filters.priority } : {}),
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

  const workspaceName  = board.project.workspace.name;
  const projectName    = board.project.name;

  return (
    <div className="noise-bg min-h-screen bg-[#0E0E11] text-zinc-100 flex flex-col font-sans">
      {/* Animated corner mesh glows */}
      <div className="mesh-glow" aria-hidden />

      {/* Everything above the mesh must have relative z-index */}
      <div className="relative z-10 flex flex-col flex-1 min-h-screen">

        {/* ── Header ── */}
        <header
          className="px-4 md:px-6 py-3 flex items-center justify-between sticky top-0 z-20"
          style={{
            background: 'rgba(14,14,18,0.75)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
          }}
        >
          {/* Left — Logo + breadcrumb tags */}
          <div className="flex items-center gap-2 md:gap-3 min-w-0">
            {/* Nexus logo mark */}
            <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{
                background: 'linear-gradient(135deg, rgba(99,102,241,0.25) 0%, rgba(139,92,246,0.15) 100%)',
                border: '1px solid rgba(99,102,241,0.3)',
                boxShadow: '0 0 12px rgba(99,102,241,0.15)',
              }}
            >
              <span className="text-indigo-400 font-bold text-[13px]">N</span>
            </div>

            {/* Breadcrumbs as tags — full on desktop, board-only on mobile */}
            <nav className="flex items-center gap-1 md:gap-1.5 text-[12px] min-w-0">
              {/* Hide workspace + project on mobile */}
              <span
                className="hidden md:inline-flex px-2 py-0.5 rounded-md font-medium text-zinc-500 transition-colors cursor-default hover:text-zinc-300"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                }}
              >
                {workspaceName}
              </span>

              <ChevronRight className="hidden md:block w-3 h-3 text-zinc-700 flex-shrink-0" />

              <span
                className="hidden md:inline-flex px-2 py-0.5 rounded-md font-medium text-zinc-400 transition-colors cursor-default hover:text-zinc-200"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                }}
              >
                {projectName}
              </span>

              <ChevronRight className="hidden md:block w-3 h-3 text-zinc-700 flex-shrink-0" />

              {/* Active board — always visible */}
              <span
                className="px-2 py-0.5 rounded-md font-semibold text-indigo-300 truncate max-w-[140px] md:max-w-[180px]"
                style={{
                  background: 'rgba(99,102,241,0.1)',
                  border: '1px solid rgba(99,102,241,0.2)',
                }}
              >
                {board.name}
              </span>

              {/* Star / favourite */}
              <button
                aria-label="Favourite this board"
                className="ml-0.5 p-1 rounded-md text-zinc-700 hover:text-amber-400 transition-colors hover:bg-amber-400/5"
              >
                <Star className="w-3 h-3" />
              </button>
            </nav>
          </div>

          {/* Right — Share */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <ShareButton />
          </div>
        </header>

        {/* ── Filter bar ── */}
        <div
          className="px-6"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', background: 'rgba(14,14,18,0.4)' }}
        >
          <div className="flex items-center justify-end py-2 gap-4 flex-wrap">
            <Suspense fallback={<div className="h-8" />}>
              <FilterBar users={users} columns={board.columns} />
            </Suspense>
          </div>
        </div>

        {/* ── Kanban board ── */}
        <main className="flex-1 overflow-hidden flex flex-col">
          <KanbanBoard
            initialColumns={board.columns}
            // @ts-ignore — Prisma DateTime types are compatible at runtime
            initialTasks={tasks}
            boardId={board.id}
            users={users}
          />
        </main>
      </div>
    </div>
  );
}
