'use client';

import { useBoardStore } from '@/store/board-store';

function hashColor(id: string): string {
  const palette = [
    '#6366f1', '#8b5cf6', '#ec4899',
    '#f59e0b', '#10b981', '#3b82f6', '#ef4444',
  ];
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) & 0xffff;
  return palette[hash % palette.length];
}

function getInitials(name: string): string {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
}

export function PresenceBar() {
  const members = useBoardStore((s) => s.presentMembers);

  if (members.length === 0) return null;

  return (
    <div className="flex items-center gap-3">
      {/* Live indicator */}
      <div className="flex items-center gap-1.5">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
        </span>
        <span className="text-[10px] font-medium text-zinc-600 tracking-[0.04em] uppercase">
          {members.length} online
        </span>
      </div>

      {/* Overlapping avatar stack */}
      <div className="flex -space-x-2.5">
        {members.slice(0, 6).map((m) => {
          const color = m.color ?? hashColor(m.id);
          return (
            <div
              key={m.id}
              title={m.name}
              className="relative w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white cursor-default transition-transform hover:scale-110 hover:z-20"
              style={{
                backgroundColor: color,
                /* Dark separator ring + coloured glow ring */
                boxShadow: `0 0 0 2px #0E0E11, 0 0 0 3.5px ${color}60, 0 0 12px ${color}30`,
              }}
            >
              {getInitials(m.name)}
            </div>
          );
        })}
        {members.length > 6 && (
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-zinc-400 cursor-default"
            style={{
              background: 'rgba(39,39,42,0.9)',
              boxShadow: '0 0 0 2px #0E0E11, 0 0 0 3.5px rgba(82,82,91,0.4)',
            }}
          >
            +{members.length - 6}
          </div>
        )}
      </div>
    </div>
  );
}
