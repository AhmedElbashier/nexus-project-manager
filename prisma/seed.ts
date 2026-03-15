import { PrismaClient, Priority, Role } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(process.cwd(), '.env.local') });
config({ path: resolve(process.cwd(), '.env') });

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Starting seed…');

  // ── Clean slate ────────────────────────────────────────────────────────────
  await prisma.taskActivity.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.task.deleteMany();
  await prisma.column.deleteMany();
  await prisma.board.deleteMany();
  await prisma.project.deleteMany();
  await prisma.workspaceMember.deleteMany();
  await prisma.workspace.deleteMany();
  await prisma.user.deleteMany();

  // ── Users ──────────────────────────────────────────────────────────────────
  console.log('👥 Creating users…');
  const alice = await prisma.user.create({
    data: {
      email: 'alice@nexus.dev',
      name: 'Alice Johnson',
      image: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Alice',
    },
  });

  const bob = await prisma.user.create({
    data: {
      email: 'bob@nexus.dev',
      name: 'Bob Smith',
      image: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Bob',
    },
  });

  const sara = await prisma.user.create({
    data: {
      email: 'sara@nexus.dev',
      name: 'Sara Chen',
      image: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sara',
    },
  });

  // ── Workspace ──────────────────────────────────────────────────────────────
  console.log('🏢 Creating workspace…');
  const workspace = await prisma.workspace.create({
    data: {
      name: 'Acme Corporation',
      slug: 'acme-corp',
      members: {
        create: [
          { userId: alice.id, role: Role.OWNER },
          { userId: bob.id, role: Role.MEMBER },
          { userId: sara.id, role: Role.MEMBER },
        ],
      },
    },
  });

  // ── Project ────────────────────────────────────────────────────────────────
  console.log('📁 Creating project…');
  const project = await prisma.project.create({
    data: {
      name: 'Mobile App Refresh',
      description: 'Redesigning the iOS and Android apps for the Q3 release.',
      workspaceId: workspace.id,
    },
  });

  // ── Board ──────────────────────────────────────────────────────────────────
  console.log('📋 Creating board…');
  const board = await prisma.board.create({
    data: { name: 'Q3 Sprints', projectId: project.id },
  });

  // ── Columns ────────────────────────────────────────────────────────────────
  console.log('📊 Creating columns…');
  const [todoCol, inProgressCol, reviewCol, doneCol] = await Promise.all([
    prisma.column.create({ data: { name: 'To Do', order: 0, boardId: board.id } }),
    prisma.column.create({ data: { name: 'In Progress', order: 1, boardId: board.id } }),
    prisma.column.create({ data: { name: 'In Review', order: 2, boardId: board.id } }),
    prisma.column.create({ data: { name: 'Done', order: 3, boardId: board.id } }),
  ]);

  // ── Tasks ──────────────────────────────────────────────────────────────────
  console.log('✅ Creating tasks…');

  // To Do
  const task1 = await prisma.task.create({
    data: {
      title: 'Design new payment flow UI',
      description:
        'Create high-fidelity Figma mockups for the updated checkout process, including error states and empty states.',
      priority: Priority.HIGH,
      order: 0,
      columnId: todoCol.id,
      assigneeId: alice.id,
    },
  });

  const task2 = await prisma.task.create({
    data: {
      title: 'Update push notification logic',
      description: 'Ensure correct device-token registration on app startup across iOS 17 and Android 14.',
      priority: Priority.MEDIUM,
      order: 1,
      columnId: todoCol.id,
      assigneeId: bob.id,
    },
  });

  await prisma.task.create({
    data: {
      title: 'Write API integration tests',
      description: 'Cover the /payments and /notifications endpoints with Jest + Supertest.',
      priority: Priority.LOW,
      order: 2,
      columnId: todoCol.id,
      assigneeId: sara.id,
    },
  });

  // In Progress
  const task3 = await prisma.task.create({
    data: {
      title: 'Refactor state management',
      description: 'Migrate legacy Context API to Zustand for better performance and DevTools support.',
      priority: Priority.HIGH,
      order: 0,
      columnId: inProgressCol.id,
      assigneeId: bob.id,
    },
  });

  await prisma.task.create({
    data: {
      title: 'Implement dark mode',
      description: 'System-aware dark/light toggle using CSS custom properties and next-themes.',
      priority: Priority.MEDIUM,
      order: 1,
      columnId: inProgressCol.id,
      assigneeId: sara.id,
    },
  });

  // In Review
  await prisma.task.create({
    data: {
      title: 'Accessibility audit',
      description: 'Run axe-core on all main routes and fix WCAG 2.1 AA violations.',
      priority: Priority.MEDIUM,
      order: 0,
      columnId: reviewCol.id,
      assigneeId: alice.id,
    },
  });

  // Done
  const task4 = await prisma.task.create({
    data: {
      title: 'Fix navigation lag on Android',
      description: 'Resolved the 300 ms delay during tab switches by debouncing gesture handlers.',
      priority: Priority.LOW,
      order: 0,
      columnId: doneCol.id,
      assigneeId: alice.id,
    },
  });

  // ── Seed activities ────────────────────────────────────────────────────────
  console.log('📜 Creating activities…');
  await Promise.all([
    prisma.taskActivity.create({
      data: { action: 'created this task', taskId: task1.id, userId: alice.id },
    }),
    prisma.taskActivity.create({
      data: { action: 'moved this to In Progress', taskId: task3.id, userId: bob.id },
    }),
    prisma.taskActivity.create({
      data: { action: 'changed priority to HIGH', taskId: task3.id, userId: alice.id },
    }),
    prisma.taskActivity.create({
      data: { action: 'moved this to Done', taskId: task4.id, userId: alice.id },
    }),
  ]);

  // ── Seed comments ──────────────────────────────────────────────────────────
  console.log('💬 Creating comments…');
  await Promise.all([
    prisma.comment.create({
      data: {
        content: 'Should we also cover the refund flow in these mockups?',
        taskId: task1.id,
        userId: bob.id,
      },
    }),
    prisma.comment.create({
      data: {
        content: 'Good point — adding a refund screen to the scope.',
        taskId: task1.id,
        userId: alice.id,
      },
    }),
    prisma.comment.create({
      data: {
        content: "I'll pair with Sara on the Zustand migration tomorrow.",
        taskId: task2.id,
        userId: bob.id,
      },
    }),
  ]);

  console.log('✨ Seed completed successfully!');
  console.log(`   Workspace : ${workspace.name} (${workspace.slug})`);
  console.log(`   Board     : ${board.name}`);
  console.log(`   Columns   : To Do, In Progress, In Review, Done`);
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
