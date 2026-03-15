# Nexus Project Manager

> Enterprise-grade, real-time, AI-powered Kanban built with **Next.js 15**, **Prisma**, **PostgreSQL**, **Pusher**, **Zustand**, **Framer Motion**, and **Gemini 1.5 Flash**.

---

## Architecture

```mermaid
graph TD
    subgraph Browser["Browser — Next.js Client Components"]
        A[KanbanBoard] -->|drag & drop| B[updateTaskOrder / batchUpdateTaskOrder]
        A -->|Zustand| Z[Board Store]
        Z -->|reactive| A
        A -->|click task| C[TaskSheet slide-over]
        C -->|edit| D[updateTaskDetails / addComment]
        C -->|AI| E[summarizeComments / suggestPriority]
        F[MagicInput] -->|AI parse| G[parseNaturalLanguageTask]
        G -->|create task| H[createTask]
        A -->|subscribe| PB[Pusher board channel]
        A -->|subscribe| PP[Pusher presence channel]
        I[FilterBar] -->|URL params + useTransition| A
    end

    subgraph NextServer["Next.js Server"]
        B --> ORM[Prisma ORM — db.ts singleton]
        D --> ORM
        H --> ORM
        B --> PS[Pusher Server SDK]
        D --> PS
        H --> PS
        E --> AI[Gemini 1.5 Flash API]
        G --> AI
        ORM --> DB[(PostgreSQL)]
        LOG[logger.ts] -.->|structured JSON| SENTRY[(Logtail / Sentry)]
    end

    subgraph PusherCloud["Pusher Channels — Cloud"]
        PS -->|trigger events| CH1["board-{id} channel"]
        PS -->|trigger events| CH2["presence-board-{id} channel"]
        CH1 -->|push to subscribers| PB
        CH2 -->|presence members + typing| PP
    end

    PP -->|setPresentMembers / setTyping| Z
    PB -->|moveTask / updateTaskFields / prependComment| Z
```

### Key data flows

| Event | Source → Store → UI |
|---|---|
| Drag card | Optimistic `useOptimistic` → `batchUpdateTaskOrder` → Pusher → all clients |
| Open task | Click → `setSelectedTask` → TaskSheet slide-over |
| Edit description | Blur → `updateTaskDetails` → Pusher `details` event → remote TaskSheets update |
| Add comment | POST → `addComment` → Pusher `comment` event → all open sheets |
| AI magic input | Natural language → Gemini → `parseNaturalLanguageTask` → `createTask` |
| AI summary | Comments array → Gemini → 3 bullet points in TaskSheet |
| Presence | Subscribe `presence-board-{id}` → PresenceBar avatars |
| Typing | `client-typing-start` event → typing indicator in TaskSheet |

---

## Tech Stack

| Category | Technology |
|---|---|
| Framework | [Next.js 15](https://nextjs.org/) — App Router, Server Actions, RSC, streaming |
| Language | TypeScript 5 (strict) |
| Styling | [Tailwind CSS v4](https://tailwindcss.com/) |
| UI Components | [Shadcn UI](https://ui.shadcn.com/) + Radix UI primitives |
| Animations | [Framer Motion 11](https://www.framer.com/motion/) — layout animations, `AnimatePresence` |
| Database ORM | [Prisma 7](https://www.prisma.io/) — singleton pattern, `$transaction` |
| Database | PostgreSQL 15+ |
| Global State | [Zustand 5](https://zustand-demo.pmnd.rs/) |
| Real-time | [Pusher Channels](https://pusher.com/channels) — public + Presence channels |
| AI | [Google Gemini 1.5 Flash](https://ai.google.dev/) via `@google/generative-ai` |
| Notifications | [Sonner](https://sonner.emilkowal.ski/) toast system |
| Drag & Drop | [@hello-pangea/dnd](https://github.com/hello-pangea/dnd) |
| Virtualization | [@tanstack/react-virtual](https://tanstack.com/virtual/latest) |
| Authentication | [Clerk](https://clerk.com/) *(env wired; swap `getDemoUserId()` in task-actions)* |
| E2E Tests | [Playwright](https://playwright.dev/) |
| Icons | [Lucide React](https://lucide.dev/) |

---

## Data Model

```mermaid
erDiagram
    Workspace ||--o{ WorkspaceMember : has
    Workspace ||--o{ Project : owns
    User ||--o{ WorkspaceMember : joins
    User ||--o{ Task : "assigned to"
    User ||--o{ Comment : writes
    User ||--o{ TaskActivity : logs
    Project ||--o{ Board : contains
    Board ||--o{ Column : has
    Column ||--o{ Task : holds
    Task ||--o{ Comment : receives
    Task ||--o{ TaskActivity : tracks
```

### Schema highlights

- **Workspace** — multi-tenant root with a unique `slug`
- **WorkspaceMember** — `Role` enum (`OWNER`, `ADMIN`, `MEMBER`, `GUEST`)
- **Task** — `deletedAt DateTime?` for soft-deletes; `@@index([columnId, order])` for query speed
- **Project** — `deletedAt DateTime?` for soft-deletes; `@@index([workspaceId])`
- All FK relations use `onDelete: Cascade`

---

## Features

### Kanban Board
- Drag-and-drop with **optimistic UI** (`useOptimistic`) — zero perceived latency
- **Batch transactions** — column reorders run in a single `prisma.$transaction`
- **Virtualization** — `@tanstack/react-virtual` renders 1 000+ tasks without lag; falls back to full render during drag for correct DnD positioning
- **Framer Motion** — `layout` + `layoutId` animations for silky card transitions

### Task Detail Sheet (Shadcn Sheet)
- Edit description (auto-save on blur)
- Change assignee via live dropdown
- Change priority + **AI auto-suggest** (Gemini analyses title + description)
- **"User is typing…"** indicator powered by Pusher client events
- **AI Summary** button — condenses comments into 3 bullet points via Gemini

### Real-time Collaboration
- **Board channel** (`board-{id}`) — broadcasts move/edit/comment/create/delete events
- **Presence channel** (`presence-board-{id}`) — shows who is online with avatar stack
- **Typing indicators** — Pusher client events notify others when someone edits a task
- **Sonner toasts** — member join/leave and task-assigned notifications

### AI Project Assistant (Gemini 1.5 Flash)
| Feature | Description |
|---|---|
| Magic Input | Natural language → structured JSON → task creation |
| Smart Summary | Thread of comments → 3 bullet points |
| Auto-Priority | Task title + description → `LOW / MEDIUM / HIGH` suggestion |

### Filtering
- Filter by assignee, priority, column, or free-text search
- URL search params (`?priority=HIGH&assignee=…`) — shareable, bookmarkable
- `useTransition` for non-blocking filter updates

### DevOps & Monitoring
- `error.tsx` — global error boundary with dev stack trace
- `not-found.tsx` — professional 404 page
- `generateMetadata` — dynamic SEO metadata per board
- `logger.ts` — structured JSON log lines; swap body for Sentry/Logtail
- `withErrorLogging` HOF — wraps every Server Action for automatic failure logging
- Playwright E2E — happy-path test suite covering board, sheet, drag, filters, AI modal

---

## Local Setup

### Prerequisites

- Node.js 20+
- PostgreSQL 15+ (local or [Neon](https://neon.tech) / [Supabase](https://supabase.com))
- A free [Pusher Channels](https://pusher.com/channels) app
- A Google AI Studio API key for [Gemini](https://aistudio.google.com/app/apikey)
- *(Optional)* A [Clerk](https://clerk.com/) application

### 1. Clone & install

```bash
git clone https://github.com/your-org/nexus-project-manager.git
cd nexus-project-manager
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in all values. See the [Environment variables](#environment-variables) table.

### 3. Apply the schema migration

```bash
npx prisma migrate dev --name enterprise-schema
```

### 4. Seed sample data

```bash
npm run db:seed
```

Creates: 3 users (Alice, Bob, Sara), workspace, project, board, 4 columns, 7 tasks, activities, comments.

### 5. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
Open a second tab or browser to see real-time collaboration.

### 6. Run E2E tests

```bash
npm run test:e2e
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | ✅* | Clerk public key |
| `CLERK_SECRET_KEY` | ✅* | Clerk secret key |
| `PUSHER_APP_ID` | ✅ | Pusher app ID |
| `NEXT_PUBLIC_PUSHER_KEY` | ✅ | Pusher publishable key |
| `PUSHER_SECRET` | ✅ | Pusher secret key |
| `NEXT_PUBLIC_PUSHER_CLUSTER` | ✅ | Pusher cluster (e.g. `us2`) |
| `GEMINI_API_KEY` | ✅ | Google AI key for Gemini features |
| `PLAYWRIGHT_BASE_URL` | ☐ | Override base URL for E2E tests |

*✅* = required for full auth; the demo runs without Clerk using a seed user.

---

## Available Scripts

```bash
npm run dev            # Next.js dev server (port 3000)
npm run build          # Production build
npm run start          # Production server
npm run lint           # ESLint
npm run db:generate    # Regenerate Prisma client
npm run db:migrate     # Apply pending migrations
npm run db:seed        # (Re-)seed the database
npm run db:studio      # Open Prisma Studio
npm run test:e2e       # Run Playwright tests (headless)
npm run test:e2e:ui    # Run Playwright tests with UI
```

---

## Project Structure

```
nexus-project-manager/
├── prisma/
│   ├── schema.prisma          # Enterprise schema — 9 models, indexes, soft deletes
│   └── seed.ts                # Sample data (users, workspace, board, tasks, comments)
├── src/
│   ├── actions/
│   │   ├── task-actions.ts    # Server Actions: move, batch, edit, create, soft-delete
│   │   └── ai-actions.ts      # Gemini: parseTask, summarizeComments, suggestPriority
│   ├── app/
│   │   ├── api/pusher/auth/
│   │   │   └── route.ts       # Pusher Presence channel auth endpoint
│   │   ├── error.tsx          # Global error boundary
│   │   ├── globals.css        # Tailwind + scrollbar utilities
│   │   ├── layout.tsx         # Root layout with Sonner Toaster
│   │   ├── not-found.tsx      # Professional 404 page
│   │   └── page.tsx           # RSC: generateMetadata, filter-aware data fetch
│   ├── components/
│   │   ├── kanban/
│   │   │   ├── filter-bar.tsx     # URL-param filter bar with useTransition
│   │   │   ├── kanban-board.tsx   # DnD + Zustand + Pusher + Presence orchestrator
│   │   │   ├── kanban-column.tsx  # Droppable column with react-virtual
│   │   │   ├── magic-input.tsx    # AI natural-language task creation
│   │   │   ├── presence-bar.tsx   # Online member avatar stack
│   │   │   ├── task-card.tsx      # Draggable card with Framer Motion layout
│   │   │   └── task-sheet.tsx     # Slide-over: edit, AI summary, typing indicator
│   │   └── ui/
│   │       ├── card.tsx           # Shadcn Card
│   │       └── sheet.tsx          # Shadcn Sheet (slide-over)
│   ├── lib/
│   │   ├── db.ts              # Singleton PrismaClient (prevents HMR leaks)
│   │   ├── logger.ts          # Structured logger + withErrorLogging HOF
│   │   ├── pusher.ts          # Server + Client Pusher singletons
│   │   └── utils.ts           # cn() helper
│   └── store/
│       └── board-store.ts     # Zustand: tasks, presence, typing indicators
├── tests/e2e/
│   └── happy-path.spec.ts     # Playwright: board, sheet, drag, comments, filters, AI
├── playwright.config.ts
├── .env.example
└── README.md
```

---

## Deployment

### Vercel (recommended)

1. Push to GitHub
2. Import at [vercel.com/new](https://vercel.com/new)
3. Add all `.env.example` variables in Vercel project settings
4. Deploy

> **Connection pooling:** Vercel Serverless Functions are stateless. Use [Prisma Accelerate](https://www.prisma.io/accelerate) or Neon's built-in pooler to avoid exhausting the PostgreSQL connection limit.

### Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN npx prisma generate && npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

---

## Conventional Commits

```bash
# 1 — Project scaffold
git commit -m "feat: init Next.js 15 project with Tailwind v4, Prisma, Pusher, Zustand"

# 2 — Enterprise schema
git commit -m "feat(schema): workspace multi-tenancy, composite indexes, soft deletes, cascades"

# 3 — High-performance Kanban core
git commit -m "feat(kanban): DnD with batch transactions, react-virtual, Framer Motion layout animations"

# 4 — Real-time sync & collaboration
git commit -m "feat(realtime): Pusher Presence API, Zustand global state, typing indicators, Sonner toasts"

# 5 — AI features + DevOps polish
git commit -m "feat(ai): Gemini magic input, comment summarization, auto-priority + error.tsx, Playwright E2E"
```

---

## Roadmap

- [ ] Clerk authentication — per-workspace board isolation
- [ ] Create / edit / delete tasks from the board UI
- [ ] Due dates with calendar picker
- [ ] File attachments via Uploadthing
- [ ] Email notifications (Resend)
- [ ] Role-based access control enforcement
- [ ] Search across all tasks with vector embeddings
- [ ] Analytics dashboard

---

## License

MIT
