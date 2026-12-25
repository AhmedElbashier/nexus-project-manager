# Nexus Project Manager

![Next.js](https://img.shields.io/badge/Next.js-App_Router-black) ![Prisma](https://img.shields.io/badge/Prisma-PostgreSQL-2D3748) ![Pusher](https://img.shields.io/badge/Pusher-realtime-300D4F) ![Playwright](https://img.shields.io/badge/tests-Playwright-2EAD33)

A real-time Kanban board: drag-and-drop tasks, a task detail sheet with comments and activity,
live presence and updates for everyone on the board, and an AI "magic input" that turns a sentence
into a structured task.

<!-- TODO before publishing: add screenshots (board, task sheet, magic input) and a CI badge.
     The old live demo (nexus-project-manager-omega.vercel.app) returned HTTP 500 on 2026-11-24: fix it, then add the link here. -->

## Highlights

- **Data model** (Prisma + PostgreSQL): User, Workspace, WorkspaceMember (roles), Project, Board, Column, Task, Comment, TaskActivity; baseline migration + seed script.
- **Real-time**: server actions write through Prisma, then trigger Pusher events on `board-{id}`; a presence channel shows who is viewing and typing.
- **State**: Zustand board store with optimistic drag-and-drop ordering (`@hello-pangea/dnd`) and virtualised columns.
- **AI** (Gemini): parse natural-language tasks, summarise comment threads, suggest priority.
- **Filtering** via URL search params + `useTransition`.
- **E2E tests**: 13 Playwright tests covering the board, task sheet, comments, priority changes, filters and the AI modal.
- **Pusher auth**: `/api/pusher/auth` only signs `presence-board-{boardId}` channels; missing or malformed `socket_id` / `channel_name` return 400.

## Architecture

```
Client components (KanbanBoard, TaskSheet, MagicInput, FilterBar)
   │ server actions                       ▲ Pusher channels (board + presence)
   ▼                                      │
Next.js server ── Prisma ── PostgreSQL    │
   ├── Pusher server SDK ─────────────────┘
   └── Gemini API (task parsing, summaries)
```

## Run locally

```bash
npm install
cp .env.example .env          # DATABASE_URL, Pusher keys, GEMINI_API_KEY
npm run db:migrate
npm run db:seed
npm run dev
npm test                      # Pusher auth validation unit tests
npm run test:e2e              # Playwright
```

## Roadmap

- GitHub Actions workflow (lint, build, Playwright against a Postgres service container)
- Authentication and per-workspace authorization checks in every server action
- Add the Dockerfile the deployment notes refer to (or remove that section)

## License

MIT © Ahmed Elbashier
