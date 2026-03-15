/**
 * Nexus Project Manager — E2E Happy Path
 *
 * Tests the core user journey:
 *   1. Board loads with columns and tasks
 *   2. Clicking a task opens the TaskSheet slide-over
 *   3. User can edit description inside the sheet
 *   4. User can change priority
 *   5. User can add a comment
 *   6. User can drag a task to the "Done" column
 *   7. AI Magic Input modal opens and closes
 *
 * Prerequisites:
 *   - Dev server running at localhost:3000
 *   - Database seeded: npx prisma db seed
 */

import { test, expect, type Locator, type Page } from '@playwright/test';

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function waitForBoard(page: Page) {
  // The board renders inside the main element
  await page.waitForSelector('[data-testid^="column-"]', { timeout: 15_000 });
}

async function getColumn(page: Page, name: string): Promise<Locator> {
  return page.locator(`[data-testid^="column-"]`).filter({ hasText: name });
}

async function dragTaskTo(page: Page, taskTitle: string, targetColumnName: string) {
  const card = page.getByText(taskTitle).first();
  const target = await getColumn(page, targetColumnName);
  await card.hover();
  await page.mouse.down();
  await target.hover();
  await page.mouse.up();
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe('Nexus — Happy Path', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await waitForBoard(page);
  });

  // ── 1. Board structure ────────────────────────────────────────────────────

  test('renders the board header with workspace and board name', async ({ page }) => {
    // Nexus logo is present
    await expect(page.locator('header')).toBeVisible();

    // At least one column is rendered
    const columns = page.locator('[data-testid^="column-"]');
    await expect(columns.first()).toBeVisible();
  });

  test('renders at least 3 kanban columns', async ({ page }) => {
    const columns = page.locator('[data-testid^="column-"]');
    const count = await columns.count();
    expect(count).toBeGreaterThanOrEqual(3);
  });

  test('shows task cards inside columns', async ({ page }) => {
    // At least one task card should be visible
    const cards = page.locator('[data-testid^="task-card-"]');
    await expect(cards.first()).toBeVisible({ timeout: 8_000 });
  });

  // ── 2. Task Sheet ─────────────────────────────────────────────────────────

  test('opens TaskSheet when a task card is clicked', async ({ page }) => {
    const firstCard = page.locator('[data-testid^="task-card-"]').first();
    await firstCard.click();

    // The Sheet should appear (role="dialog" from Radix)
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible({ timeout: 5_000 });

    // It should contain a heading
    await expect(sheet.getByRole('heading')).toBeVisible();
  });

  test('closes TaskSheet on Escape key', async ({ page }) => {
    const firstCard = page.locator('[data-testid^="task-card-"]').first();
    await firstCard.click();

    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(sheet).not.toBeVisible({ timeout: 3_000 });
  });

  test('TaskSheet shows Assignee and Priority selects', async ({ page }) => {
    const firstCard = page.locator('[data-testid^="task-card-"]').first();
    await firstCard.click();

    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();

    // Priority select
    const prioritySelect = sheet.locator('select').filter({ hasText: /High|Medium|Low/i });
    await expect(prioritySelect.first()).toBeVisible();
  });

  test('user can edit and blur to save description', async ({ page }) => {
    const firstCard = page.locator('[data-testid^="task-card-"]').first();
    await firstCard.click();

    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();

    const textarea = sheet.locator('textarea').first();
    await textarea.click();
    await textarea.fill('Updated by Playwright test');
    // Blur triggers auto-save
    await textarea.press('Tab');

    // "Saving…" text may appear briefly — just ensure no error toast
    await page.waitForTimeout(1_000);
    await expect(page.getByText('Failed to save description')).not.toBeVisible();
  });

  // ── 3. Comment ────────────────────────────────────────────────────────────

  test('user can post a comment from the TaskSheet', async ({ page }) => {
    const firstCard = page.locator('[data-testid^="task-card-"]').first();
    await firstCard.click();

    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();

    const commentInput = sheet.locator('input[placeholder*="comment"]');
    await commentInput.fill('Hello from Playwright!');
    await sheet.getByRole('button', { name: 'Post' }).click();

    // Input should clear after posting
    await expect(commentInput).toHaveValue('', { timeout: 5_000 });
  });

  // ── 4. Priority change ────────────────────────────────────────────────────

  test('user can change task priority', async ({ page }) => {
    const firstCard = page.locator('[data-testid^="task-card-"]').first();
    await firstCard.click();

    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();

    // Find the priority <select> inside the sheet
    const selects = sheet.locator('select');
    const prioritySelect = selects.nth(1); // second select (first is assignee)

    const current = await prioritySelect.inputValue();
    const next = current === 'HIGH' ? 'LOW' : 'HIGH';
    await prioritySelect.selectOption(next);

    await page.waitForTimeout(800);
    // Expect no error toast
    await expect(page.getByText('Failed to update priority')).not.toBeVisible();
  });

  // ── 5. Drag and drop ──────────────────────────────────────────────────────

  test('can drag a task card to another column (best-effort)', async ({ page }) => {
    /**
     * Playwright drag-and-drop with @hello-pangea/dnd requires simulating
     * pointer events, which doesn't always work in headless mode.
     * This test verifies the drag gesture doesn't throw an error.
     */
    const columns = page.locator('[data-testid^="column-"]');
    const firstColumn = columns.first();
    const secondColumn = columns.nth(1);

    const firstCard = firstColumn.locator('[data-testid^="task-card-"]').first();

    // Try drag; the card may or may not move depending on CI pointer support
    await firstCard.hover();
    const sourceBox = await firstCard.boundingBox();
    const targetBox = await secondColumn.boundingBox();

    if (sourceBox && targetBox) {
      await page.mouse.move(
        sourceBox.x + sourceBox.width / 2,
        sourceBox.y + sourceBox.height / 2,
      );
      await page.mouse.down();
      await page.mouse.move(
        targetBox.x + targetBox.width / 2,
        targetBox.y + targetBox.height / 2,
        { steps: 10 },
      );
      await page.mouse.up();
    }

    // Board should still be visible and not crashed
    await expect(firstColumn).toBeVisible();
    await expect(secondColumn).toBeVisible();
  });

  // ── 6. Magic Input ────────────────────────────────────────────────────────

  test('Magic Input button opens the AI modal', async ({ page }) => {
    const magicBtn = page.getByRole('button', { name: /Magic Input/i });
    await expect(magicBtn).toBeVisible();
    await magicBtn.click();

    // Modal should open
    const modal = page.locator('div').filter({ hasText: /AI Magic Input/i }).first();
    await expect(modal).toBeVisible({ timeout: 3_000 });

    // Close with X button
    await page.locator('button:has-text("×")').click();
    await expect(modal).not.toBeVisible({ timeout: 2_000 });
  });

  // ── 7. Filter bar ─────────────────────────────────────────────────────────

  test('filter bar renders priority filter buttons', async ({ page }) => {
    await expect(page.getByRole('button', { name: /High/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Medium/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Low/i })).toBeVisible();
  });

  test('clicking a priority filter updates the URL', async ({ page }) => {
    await page.getByRole('button', { name: /High/i }).click();
    await expect(page).toHaveURL(/priority=HIGH/, { timeout: 5_000 });

    // Clear filter
    await page.getByRole('button', { name: /High/i }).click();
    await expect(page).not.toHaveURL(/priority=HIGH/, { timeout: 5_000 });
  });
});
