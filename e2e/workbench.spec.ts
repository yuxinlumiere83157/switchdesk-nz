import { expect, test } from '@playwright/test';

test.describe('SwitchDesk NZ L2 Workbench E2E', () => {
  test('loads the 120-ticket queue and filters by SLA Breached and search query', async ({ page }) => {
    await page.goto('/');

    // Queue renders all 120 synthetic tickets by default
    await expect(page.getByText('Showing 120 of 120 synthetic tickets')).toBeVisible();
    await expect(page.locator('tbody tr.queue-row')).toHaveCount(120);

    // Filter to SLA Breached via KPI card
    await page.getByRole('button', { name: /SLA Breached/i }).click();
    const breachedRows = page.locator('tbody tr.queue-row');
    await expect(breachedRows).toHaveCount(14);
    await expect(breachedRows.first()).toHaveClass(/sla-BREACHED/);

    // Narrow further using search input
    const search = page.getByPlaceholder(/Search ticket ID/i);
    await search.fill('SD-1011');
    await expect(page.locator('tbody tr.queue-row')).toHaveCount(1);
    await expect(page.locator('tbody tr.queue-row').first()).toContainText('SD-1011');
    await expect(page.locator('tbody tr.queue-row').first()).toContainText('MDC');
  });

  test('displays deterministic evidence chain for a ticket and opens linked KB modal', async ({
    page
  }) => {
    await page.goto('/');

    // Click MDC safety-override ticket SD-1011 in the queue
    await page.locator('tbody tr.queue-row', { hasText: 'SD-1011' }).click();

    const inspector = page.getByLabel('Ticket Triage Inspector');
    await expect(inspector).toContainText('SD-1011');
    await expect(inspector).toContainText('MDC PROTECTED');
    await expect(inspector).toContainText('MOD-MDC-01');
    await expect(inspector).toContainText('RULE-002');
    await expect(inspector).toContainText('signals.switchStage');
    await expect(inspector).toContainText('SLA Pause Blocked');

    // Open recommended KB-101 article in inline reader modal
    await inspector.getByRole('button', { name: /KB-101/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('KB-101');
    await expect(dialog).toContainText('docs/kb/KB-101-icp-switch-stuck-nt-an-cs.md');
    await expect(dialog).toContainText('Premises electrically disconnected');

    await dialog.getByRole('button', { name: /Close/i }).click();
    await expect(dialog).toBeHidden();
  });

  test('closes the KB reader and Rule Simulator dialogs with the Escape key', async ({ page }) => {
    await page.goto('/');

    await page.getByLabel('Ticket Triage Inspector').getByRole('button', { name: /KB-102/i }).click();
    const kbDialog = page.getByRole('dialog', { name: /KB-102/ });
    await expect(kbDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(kbDialog).toBeHidden();

    await page.getByRole('button', { name: /Test Rule Engine/i }).click();
    const simDialog = page.getByRole('dialog', { name: /Rule Simulator/ });
    await expect(simDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(simDialog).toBeHidden();
  });

  test('Escape closes only the top dialog when the KB reader and Rule Simulator are both open', async ({
    page
  }) => {
    await page.goto('/?kb=KB-102&sim=open');

    const kbDialog = page.getByRole('dialog', { name: /KB-102/ });
    const simDialog = page.getByRole('dialog', { name: /Rule Simulator/ });
    await expect(page.locator('dialog[aria-labelledby="kb-modal-title"]')).toBeVisible();
    await expect(simDialog.getByRole('button', { name: 'Close' })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(simDialog).toBeHidden();
    await expect(kbDialog.getByRole('button', { name: 'Close' })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(kbDialog).toBeHidden();
  });

  for (const query of ['?demo=1.5', '?demo=-1', '?kb=constructor', '?kb=__proto__']) {
    test(`ignores invalid deep-link parameter ${query} instead of crashing`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));

      await page.goto(`/${query}`);
      await expect(page.getByText('Showing 120 of 120 synthetic tickets')).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }

  test('an external wait does not hide an SLA breach after advancing the clock', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '+4h' }).click();

    const row = page.locator('tbody tr.queue-row', { hasText: 'SD-1030' });
    await expect(row).toHaveClass(/sla-BREACHED/);
    await row.click();

    const inspector = page.getByLabel('Ticket Triage Inspector');
    await expect(inspector).toContainText('Breached by');
    await expect(inspector).toContainText('External Wait:');
    await expect(inspector).toContainText('Pause Not Applied');
  });

  test('shows an empty inspector (not an unrelated ticket) when filters match nothing', async ({
    page
  }) => {
    await page.goto('/');

    await page.getByPlaceholder(/Search ticket ID/i).fill('no-such-ticket');
    await expect(page.locator('tbody tr.queue-row')).toHaveCount(0);

    const inspector = page.getByLabel('Ticket Triage Inspector');
    await expect(inspector).toContainText('No ticket selected');
    await expect(inspector).not.toContainText('SD-1001');
    await expect(page.getByRole('button', { name: /Total Synthetic Queue/i })).not.toHaveClass(/active/);
  });

  test('evaluates rule precedence conflict and MDC override live in Rule Simulator', async ({
    page
  }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /Test Rule Engine/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Default state has switchStage=NT_SENT & switchAgeBusinessDays=5 -> matches RULE-002 (P3, L2)
    await expect(dialog).toContainText('RULE-002');
    await expect(dialog).toContainText('Priority P3');
    await expect(dialog).toContainText('Escalate L2');

    // Toggle MDC checkbox -> MOD-MDC-01 elevates P3 -> P1 while keeping RULE-002
    await dialog.getByLabel(/Medically Dependent Customer/i).check();
    await expect(dialog).toContainText('Priority P1');
    await expect(dialog).toContainText('MOD-MDC-01');

    // Conflict scenario: also set SFTP Batch Status = FAILED -> RULE-001 (order 10) must beat RULE-002 (order 20)
    await dialog.getByLabel('SFTP Batch Status').selectOption('FAILED');
    await expect(dialog).toContainText('RULE-001');
    await expect(dialog).toContainText('Escalate L3');
    await expect(dialog).toContainText('signals.sftpBatchStatus');
  });

  test('shows only the observed billing spike when editing the simulator by label', async ({ page }) => {
    await page.goto('/?sim=open');
    const dialog = page.getByRole('dialog', { name: /Rule Simulator/ });
    await dialog.getByLabel('Switch Stage').selectOption('NONE');
    await dialog.getByLabel('Invoice Variance (%)').fill('200');
    await expect(dialog).toContainText('RULE-004');
    await expect(dialog).toContainText('Invoice variance (+200%) against baseline; billing cause requires investigation.');
  });
  test('keeps keyboard focus inside the simulator and restores it on close', async ({ page }) => {
    await page.goto('/');
    const trigger = page.getByRole('button', { name: /Test Rule Engine/ });
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: /Rule Simulator/ });
    const close = dialog.getByRole('button', { name: 'Close' });
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByLabel('Portal Error Code')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();

    await dialog.getByLabel('Invoice Variance (%)').focus();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.press('Enter');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(trigger).toBeFocused();
  });
});
