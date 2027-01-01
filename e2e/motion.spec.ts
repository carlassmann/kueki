import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/app');
  await page.getByTestId('create-room').click();
  await page.getByTestId('role-parent').click();
  await page.getByTestId('submit-room').click();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');
});

test('the connection tooltip fades on entry and exit', async ({ page }) => {
  const tooltip = page.getByTestId('tooltip');
  await page.evaluate(() => {
    // Hiding the native popover can cancel transitionend on the final frame.
    document.addEventListener('transitionrun', (event) => {
      if (event.propertyName !== 'opacity' || !(event.target instanceof HTMLElement)) return;
      if (event.target.dataset.slot === 'tooltip')
        document.documentElement.dataset.tooltipFade = event.target.hasAttribute('data-open')
          ? 'in'
          : 'out';
    });
  });
  await page.getByTestId('connection-status').hover();
  await expect(tooltip).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-tooltip-fade', 'in');
  await expect(tooltip).toHaveCSS('opacity', '1');
  for (const composition of [{ isComposing: true }, { keyCode: 229 }]) {
    await page.getByTestId('connection-status').dispatchEvent('keydown', {
      key: 'Escape',
      ...composition,
    });
    await expect(tooltip).toHaveAttribute('data-open', '');
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-tooltip-fade', 'out');
  await expect(tooltip).toBeHidden();
});

test('reduced motion stops the pulse, tooltip, sheet and backdrop animations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const status = page.getByTestId('connection-status');
  await expect(status.locator('i')).toHaveCSS('animation-name', 'none', { pseudo: 'after' });
  await status.hover();
  const tooltip = page.getByTestId('tooltip');
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveCSS('transition-duration', '0s');
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('open-privacy').click();
  const sheet = page.getByTestId('privacy-modal');
  await expect(sheet).toHaveCSS('animation-name', 'none');
  expect(await sheet.evaluate((el) => getComputedStyle(el, '::backdrop').animationName)).toBe(
    'none',
  );
  const box = (await sheet.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 150, { steps: 5 });
  await page.mouse.up();
  await expect(sheet).toBeHidden();
});
