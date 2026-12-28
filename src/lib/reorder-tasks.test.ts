import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  applyTaskOrderUpdates,
  orderUpdatesFromReorder,
  reorderTasks,
} from './reorder-tasks';

type Task = { id: string; columnId: string; order: number; title: string };

function col(
  columnId: string,
  ids: string[],
): Task[] {
  return ids.map((id, order) => ({
    id,
    columnId,
    order,
    title: id,
  }));
}

function ordersIn(tasks: Task[], columnId: string): string[] {
  return tasks
    .filter((t) => t.columnId === columnId)
    .sort((a, b) => a.order - b.order)
    .map((t) => t.id);
}

function assertDenseOrders(tasks: Task[], columnId: string) {
  const inCol = tasks
    .filter((t) => t.columnId === columnId)
    .sort((a, b) => a.order - b.order);
  inCol.forEach((t, i) => {
    assert.equal(t.order, i, `${t.id} should have order ${i}`);
  });
  const orderValues = inCol.map((t) => t.order);
  assert.equal(new Set(orderValues).size, orderValues.length, 'duplicate orders');
}

describe('reorderTasks — same column', () => {
  const tasks = col('todo', ['A', 'B', 'C']);

  it('moves the first task to the end', () => {
    const next = reorderTasks(tasks, 'A', 'todo', 2);
    assert.deepEqual(ordersIn(next, 'todo'), ['B', 'C', 'A']);
    assertDenseOrders(next, 'todo');
  });

  it('moves the last task to the start', () => {
    const next = reorderTasks(tasks, 'C', 'todo', 0);
    assert.deepEqual(ordersIn(next, 'todo'), ['C', 'A', 'B']);
    assertDenseOrders(next, 'todo');
  });

  it('swaps adjacent tasks (B before A)', () => {
    const next = reorderTasks(tasks, 'B', 'todo', 0);
    assert.deepEqual(ordersIn(next, 'todo'), ['B', 'A', 'C']);
    assertDenseOrders(next, 'todo');
  });

  it('is a no-op when the destination index matches the source', () => {
    const next = reorderTasks(tasks, 'B', 'todo', 1);
    assert.deepEqual(ordersIn(next, 'todo'), ['A', 'B', 'C']);
    assertDenseOrders(next, 'todo');
  });
});

describe('reorderTasks — cross column', () => {
  const tasks = [
    ...col('todo', ['A', 'B', 'C']),
    ...col('doing', ['D', 'E']),
  ];

  it('inserts at the start of the destination column and reindexes the source', () => {
    const next = reorderTasks(tasks, 'B', 'doing', 0);
    assert.deepEqual(ordersIn(next, 'todo'), ['A', 'C']);
    assert.deepEqual(ordersIn(next, 'doing'), ['B', 'D', 'E']);
    assertDenseOrders(next, 'todo');
    assertDenseOrders(next, 'doing');
  });

  it('inserts in the middle of the destination column', () => {
    const next = reorderTasks(tasks, 'A', 'doing', 1);
    assert.deepEqual(ordersIn(next, 'todo'), ['B', 'C']);
    assert.deepEqual(ordersIn(next, 'doing'), ['D', 'A', 'E']);
  });

  it('appends at the end of the destination column', () => {
    const next = reorderTasks(tasks, 'C', 'doing', 2);
    assert.deepEqual(ordersIn(next, 'todo'), ['A', 'B']);
    assert.deepEqual(ordersIn(next, 'doing'), ['D', 'E', 'C']);
  });

  it('clamps an oversized destIndex to the end', () => {
    const next = reorderTasks(tasks, 'A', 'doing', 99);
    assert.deepEqual(ordersIn(next, 'doing'), ['D', 'E', 'A']);
  });
});

describe('reorderTasks — edge cases', () => {
  it('returns the same array when the task id is unknown', () => {
    const tasks = col('todo', ['A', 'B']);
    const next = reorderTasks(tasks, 'missing', 'todo', 0);
    assert.equal(next, tasks);
  });

  it('preserves unrelated task fields', () => {
    const tasks = col('todo', ['A', 'B']);
    const next = reorderTasks(tasks, 'A', 'todo', 1);
    assert.equal(next.find((t) => t.id === 'A')?.title, 'A');
  });
});

describe('orderUpdatesFromReorder', () => {
  it('emits only tasks whose order or column changed', () => {
    const before = col('todo', ['A', 'B', 'C']);
    const after = reorderTasks(before, 'A', 'todo', 2);
    const updates = orderUpdatesFromReorder(before, after);

    assert.deepEqual(
      updates.sort((a, b) => a.id.localeCompare(b.id)),
      [
        { id: 'A', order: 2, columnId: 'todo' },
        { id: 'B', order: 0, columnId: 'todo' },
        { id: 'C', order: 1, columnId: 'todo' },
      ],
    );
  });

  it('includes source and destination siblings for a cross-column move', () => {
    const before = [...col('todo', ['A', 'B']), ...col('doing', ['D'])];
    const after = reorderTasks(before, 'A', 'doing', 0);
    const updates = orderUpdatesFromReorder(before, after);
    const byId = Object.fromEntries(updates.map((u) => [u.id, u]));

    assert.deepEqual(byId.A, { id: 'A', order: 0, columnId: 'doing' });
    assert.deepEqual(byId.B, { id: 'B', order: 0, columnId: 'todo' });
    assert.deepEqual(byId.D, { id: 'D', order: 1, columnId: 'doing' });
  });
});

/**
 * Documents the previous broken algorithm (assign dest index, then sort+renumber)
 * so the regression stays visible if someone reintroduces it.
 */
describe('legacy same-column algorithm (regression)', () => {
  function brokenOptimistic(
    state: Task[],
    taskId: string,
    newColumnId: string,
    newOrder: number,
  ): Task[] {
    const next = state.map((t) =>
      t.id === taskId
        ? { ...t, columnId: newColumnId, order: newOrder }
        : { ...t },
    );
    const inCol = next
      .filter((t) => t.columnId === newColumnId)
      .sort((a, b) => a.order - b.order);
    inCol.forEach((t, i) => {
      const found = next.find((x) => x.id === t.id);
      if (found) found.order = i;
    });
    return next;
  }

  it('fails to place A at the end when dragging 0 → 2', () => {
    const tasks = col('todo', ['A', 'B', 'C']);
    const broken = brokenOptimistic(tasks, 'A', 'todo', 2);
    // Duplicate-order collision sorts A before C → wrong final layout
    assert.deepEqual(ordersIn(broken, 'todo'), ['B', 'A', 'C']);
    assert.notDeepEqual(ordersIn(broken, 'todo'), ['B', 'C', 'A']);

    const fixed = reorderTasks(tasks, 'A', 'todo', 2);
    assert.deepEqual(ordersIn(fixed, 'todo'), ['B', 'C', 'A']);
    assert.deepEqual(ordersIn(tasks, 'todo'), ['A', 'B', 'C']);
  });
});

describe('applyTaskOrderUpdates', () => {
  it('lands on the saved layout when a batch payload is applied at once', () => {
    // After C then D are moved to index 0, the server stores D, C, A, B.
    const before = col('todo', ['A', 'B', 'C', 'D']);
    const afterC = reorderTasks(before, 'C', 'todo', 0);
    const afterD = reorderTasks(afterC, 'D', 'todo', 0);
    const updates = orderUpdatesFromReorder(before, afterD);

    const applied = applyTaskOrderUpdates(before, updates);
    assert.deepEqual(ordersIn(applied, 'todo'), ['D', 'C', 'A', 'B']);
    assertDenseOrders(applied, 'todo');
  });

  it('does not treat batch orders as successive splice indexes', () => {
    const before = col('todo', ['A', 'B', 'C', 'D']);
    const afterC = reorderTasks(before, 'C', 'todo', 0);
    const afterD = reorderTasks(afterC, 'D', 'todo', 0);
    const updates = orderUpdatesFromReorder(before, afterD);

    let replayed = before;
    for (const update of updates) {
      replayed = reorderTasks(replayed, update.id, update.columnId, update.order);
    }
    assert.notDeepEqual(ordersIn(replayed, 'todo'), ['D', 'C', 'A', 'B']);
  });
});
